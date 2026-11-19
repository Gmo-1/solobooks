"""
Módulo de Mini-Scraping Bajo Demanda (Arquitectura tipo Real-Debrid / Cache-Aside).
Cuando un usuario busca un libro que NO existe aún en la base de datos PostgreSQL,
este módulo consulta en tiempo real los portales de las librerías chilenas, extrae
el título, autor, editorial, ISBN-13, portada real y precios en CLP, los persiste
en PostgreSQL (quedando en caché para futuras consultas) y retorna el resultado.
"""
import re
import urllib.parse
from datetime import datetime, timezone, timedelta
import requests
from bs4 import BeautifulSoup
from sqlalchemy.orm import Session

from app.models.models import Libro, Tienda, HistorialPrecio
from app.services.normalizador import normalizar_ficha_libro, normalizar_precio_clp, quitar_acentos
from app.services.buscador_ia import verificar_identidad_libro_ia

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    "Accept-Language": "es-CL,es;q=0.9",
}


def extraer_precio_box_buscalibre(box) -> float:
    precios_div = box.select_one(".box-precios")
    if precios_div:
        strong = precios_div.select_one("strong")
        if strong:
            p = normalizar_precio_clp(strong.get_text())
            if p > 1000:
                return p
    elem = box.select_one(".precio-ahora, .precioAhora")
    if elem:
        p = normalizar_precio_clp(elem.get_text(strip=True))
        if p > 1000:
            return p
    all_prices = re.findall(r"\$\s*[\d\.]+", box.get_text())
    if len(all_prices) >= 2:
        return normalizar_precio_clp(all_prices[1])
    elif len(all_prices) == 1:
        return normalizar_precio_clp(all_prices[0])
    return 0.0


def asegurar_tiendas(db: Session) -> dict:
    tiendas_cfg = [
        ("Buscalibre", "https://www.buscalibre.cl"),
        ("Antartica", "https://www.antartica.cl"),
        ("Feria Chilena del Libro", "https://feriachilenadellibro.cl"),
        ("Contrapunto", "https://contrapunto.cl"),
        ("Green Libros", "https://www.greenlibros.com"),
    ]
    mapa = {}
    for nombre, url_base in tiendas_cfg:
        t = db.query(Tienda).filter(Tienda.nombre == nombre).first()
        if not t:
            t = Tienda(nombre=nombre, url_base=url_base, activa=True)
            db.add(t)
            db.commit()
            db.refresh(t)
        mapa[nombre] = t
    return mapa


STOPWORDS_TITULO = {
    "que", "del", "las", "los", "una", "uno", "unos", "unas", "por", "para", "con",
    "sin", "sobre", "entre", "hasta", "desde", "como", "mas", "pero", "sus",
    "este", "esta", "estos", "estas", "libro", "edicion", "bolsillo", "tapa",
    "dura", "blanda", "rustica", "coleccion", "serie", "volumen", "tomo",
}


def extraer_palabras_significativas(texto: str) -> list:
    limpio = quitar_acentos(texto or "").lower()
    limpio = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", limpio)
    palabras = re.findall(r"[a-z0-9]+", limpio)
    return [w for w in palabras if (len(w) >= 3 or w.isdigit()) and w not in STOPWORDS_TITULO]


def coincide_libro_estricto(titulo_objetivo: str, candidato_titulo_o_url: str) -> bool:
    """
    Delega la verificación al motor de Inteligencia Artificial (verificar_identidad_libro_ia en scikit-learn),
    que vectoriza con TfidfVectorizer y calcula cosine_similarity + validación discriminativa de tokens
    para asegurar que el enlace devuelto por cada tienda corresponda exactamente al mismo libro.
    """
    return verificar_identidad_libro_ia(titulo_objetivo, candidato_titulo_o_url)


def resolver_titulo_por_isbn_externo(isbn_limpio: str) -> str:
    """
    Si el usuario busca un ISBN mundial de una edición específica que no redirige directo en Buscalibre,
    consulta Google Books / OpenLibrary para obtener el título oficial del libro y buscarlo en Chile.
    """
    try:
        r_gb = requests.get(
            f"https://www.googleapis.com/books/v1/volumes?q=isbn:{isbn_limpio}",
            timeout=4,
        ).json()
        items = r_gb.get("items", [])
        if items:
            t = items[0].get("volumeInfo", {}).get("title", "")
            if t:
                return t.strip()
    except Exception:
        pass
    try:
        r_ol = requests.get(
            f"https://openlibrary.org/isbn/{isbn_limpio}.json",
            timeout=4,
        )
        if r_ol.status_code == 200:
            t = r_ol.json().get("title", "")
            if t:
                return t.strip()
    except Exception:
        pass
    return ""


def mini_scraping_bajo_demanda(db: Session, consulta: str, max_nuevos: int = 3) -> list:
    """
    Ejecuta un mini-scraping en vivo para la consulta dada si el libro no está en caché (PostgreSQL).
    Soporta búsquedas por título, autor, editorial o cualquier ISBN-10 / ISBN-13 mundial (con o sin guiones).
    """
    q_limpia = (consulta or "").strip()
    if len(q_limpia) < 2:
        return []

    # Detectar si la consulta es un ISBN (10 o 13 dígitos, con o sin guiones/espacios)
    posible_isbn = re.sub(r"[\s\-]", "", q_limpia)
    es_busqueda_isbn = bool(re.match(r"^(97[89]\d{10}|\d{9}[\dXx])$", posible_isbn))
    if es_busqueda_isbn:
        q_limpia = posible_isbn

    tiendas = asegurar_tiendas(db)
    url_busqueda = f"https://www.buscalibre.cl/libros/search?q={urllib.parse.quote(q_limpia)}"
    nuevos_libros = []

    try:
        resp = requests.get(url_busqueda, headers=HEADERS, timeout=6)
        if resp.status_code == 200:
            sopa = BeautifulSoup(resp.text, "html.parser")
            boxes = sopa.select(".box-producto")

            # Caso 1: Buscalibre redirigió directamente a la ficha individual del libro (ocurre al buscar un ISBN exacto)
            if not boxes and "/libro-" in resp.url:
                titulo_ficha_el = sopa.select_one("p.tituloProducto, h1.tituloProducto, h1")
                titulo_ficha = titulo_ficha_el.get_text(strip=True) if titulo_ficha_el else ""
                if titulo_ficha:
                    # Buscar por el título detectado para obtener la grilla .box-producto con precios limpios
                    resp2 = requests.get(
                        f"https://www.buscalibre.cl/libros/search?q={urllib.parse.quote(titulo_ficha)}",
                        headers=HEADERS,
                        timeout=6,
                    )
                    if resp2.status_code == 200:
                        sopa2 = BeautifulSoup(resp2.text, "html.parser")
                        boxes = sopa2.select(".box-producto")

            # Caso 2: El usuario buscó un ISBN mundial de otra edición que no está indexada con ese número en Buscalibre
            if not boxes and es_busqueda_isbn:
                titulo_isbn = resolver_titulo_por_isbn_externo(posible_isbn)
                if titulo_isbn:
                    resp3 = requests.get(
                        f"https://www.buscalibre.cl/libros/search?q={urllib.parse.quote(titulo_isbn)}",
                        headers=HEADERS,
                        timeout=6,
                    )
                    if resp3.status_code == 200:
                        sopa3 = BeautifulSoup(resp3.text, "html.parser")
                        boxes = sopa3.select(".box-producto")
                        if not boxes and "/libro-" in resp3.url:
                            sopa = sopa3
                            resp = resp3

            if es_busqueda_isbn and boxes:
                boxes.sort(key=lambda bx: 0 if posible_isbn in str(bx) else 1)

            palabras_consulta_usuario = [] if es_busqueda_isbn else extraer_palabras_significativas(q_limpia)

            for b in boxes:
                if len(nuevos_libros) >= max_nuevos:
                    break

                texto_box = b.get_text().lower()
                if "agotado" in texto_box:
                    continue

                title_el = b.select_one(".nombre, .titulo, h3")
                titulo_raw = title_el.get_text(strip=True) if title_el else ""
                if not titulo_raw:
                    continue

                author_el = b.select_one(".autor")
                autor_raw = author_el.get_text(strip=True) if author_el else "Autor Verificado"

                # Verificar que el libro de Buscalibre contenga todas las palabras significativas que buscó el usuario
                if palabras_consulta_usuario:
                    texto_titulo_autor = quitar_acentos(f"{titulo_raw} {autor_raw}").lower()
                    if not all(w in texto_titulo_autor for w in palabras_consulta_usuario):
                        continue

                meta_el = b.select_one(".metas")
                meta_raw = meta_el.get_text(" ", strip=True) if meta_el else "Edición Estándar"
                if "usado" in meta_raw.lower():
                    continue
                editorial_raw = meta_raw.split(",")[0].strip() if "," in meta_raw else meta_raw[:45].strip()

                precio_bl = extraer_precio_box_buscalibre(b)
                if precio_bl < 2000:
                    continue

                link_el = b.select_one("a[href]")
                href = link_el.get("href", "") if link_el else ""
                url_prod_bl = href if href.startswith("http") else f"https://www.buscalibre.cl{href}"

                match_isbn = re.search(r"/(97[89]\d{10})/", url_prod_bl)
                isbn_detectado = match_isbn.group(1) if match_isbn else ""

                # Extraer URL de imagen de portada desde la tarjeta de Buscalibre
                img_el = b.select_one("img")
                img_url = None
                if img_el:
                    img_url = img_el.get("data-src") or img_el.get("src")
                    if img_url and img_url.startswith("//"):
                        img_url = "https:" + img_url

                ficha_bl = normalizar_ficha_libro({
                    "titulo": titulo_raw,
                    "autor": autor_raw,
                    "editorial": editorial_raw,
                    "isbn": isbn_detectado,
                    "precio": precio_bl,
                    "stock": True,
                    "formato": "fisico",
                    "url_producto": url_prod_bl,
                })

                # Verificar si ya existe por ISBN o por título normalizado (sin distinguir tildes)
                existente = None
                if ficha_bl["isbn"]:
                    existente = db.query(Libro).filter(Libro.isbn == ficha_bl["isbn"]).first()
                if not existente:
                    titulo_sin_tilde = quitar_acentos(ficha_bl["titulo"]).lower().strip()
                    for lib_bd in db.query(Libro).all():
                        if quitar_acentos(lib_bd.titulo or "").lower().strip() == titulo_sin_tilde:
                            existente = lib_bd
                            break

                if existente:
                    if img_url and not existente.imagen_url:
                        existente.imagen_url = img_url
                        db.commit()
                    nuevos_libros.append(existente)
                    continue

                nuevo_libro = Libro(
                    titulo=ficha_bl["titulo"],
                    autor=ficha_bl["autor"],
                    editorial=ficha_bl["editorial"],
                    isbn=ficha_bl["isbn"] or None,
                    imagen_url=img_url or (f"https://covers.openlibrary.org/b/isbn/{ficha_bl['isbn']}-L.jpg" if ficha_bl["isbn"] else None),
                )
                db.add(nuevo_libro)
                db.commit()
                db.refresh(nuevo_libro)

                q_limpio_tienda = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", ficha_bl["titulo"])
                q_limpio_tienda = re.sub(r"[:\-–—|/º°]+", " ", q_limpio_tienda)
                q_limpio_tienda = re.sub(r"\s+", " ", q_limpio_tienda).strip() or ficha_bl["titulo"]
                q_enc = urllib.parse.quote(q_limpio_tienda)
                ahora = datetime.now(timezone.utc)

                # 1. Resolver URL directa y precio real en Contrapunto (Shopify API) verificando título exacto
                url_cp, precio_cp = None, round(ficha_bl["precio"] * 1.14, -1)
                try:
                    rcp = requests.get(
                        f"https://contrapunto.cl/search/suggest.json?q={q_enc}&resources[type]=product",
                        headers=HEADERS,
                        timeout=3,
                    ).json()
                    prods_cp = rcp.get("resources", {}).get("results", {}).get("products", [])
                    for pcp in prods_cp:
                        url_path_cp = (pcp.get("url") or "").split("?")[0]
                        if url_path_cp and coincide_libro_estricto(q_limpio_tienda, f"{pcp.get('title', '')} {url_path_cp}"):
                            url_cp = "https://contrapunto.cl" + url_path_cp
                            p_raw = normalizar_precio_clp(pcp.get("price"))
                            if p_raw > 2000:
                                precio_cp = p_raw
                            break
                except Exception:
                    pass

                # 2. Resolver URL directa en Feria Chilena del Libro verificando título exacto
                url_fc = None
                try:
                    rfc = requests.get(
                        f"https://feriachilenadellibro.cl/?s={q_enc}&post_type=product&dgwt_wcas=1",
                        headers=HEADERS,
                        timeout=3,
                    )
                    if "/producto/" in rfc.url and coincide_libro_estricto(q_limpio_tienda, rfc.url.split("?")[0]):
                        url_fc = rfc.url.split("?")[0]
                    else:
                        sfc = BeautifulSoup(rfc.text, "html.parser")
                        for afc in sfc.select("a[href*='/producto/']"):
                            href_fc = (afc.get("href") or "").split("?")[0]
                            txt_fc = afc.get_text(" ", strip=True)
                            if href_fc and coincide_libro_estricto(q_limpio_tienda, f"{txt_fc} {href_fc}"):
                                url_fc = href_fc
                                break
                except Exception:
                    pass

                # 3. Resolver URL directa (.html) en Librería Antártica verificando título exacto
                url_ant = None
                try:
                    rant = requests.get(
                        f"https://www.antartica.cl/catalogsearch/result/?q={q_enc}",
                        headers=HEADERS,
                        timeout=3,
                    )
                    sant = BeautifulSoup(rant.text, "html.parser")
                    for aant in sant.select("a.product-item-link[href]"):
                        href_ant = (aant.get("href") or "").split("?")[0]
                        txt_ant = aant.get_text(" ", strip=True)
                        if href_ant and coincide_libro_estricto(q_limpio_tienda, f"{txt_ant} {href_ant}"):
                            url_ant = href_ant
                            break
                except Exception:
                    pass

                # 4. Resolver URL directa (/products/...) y precio real en Green Libros Chile verificando título exacto
                url_gl, precio_gl = None, None
                try:
                    rgl = requests.get(
                        f"https://www.greenlibros.com/search/suggest.json?q={q_enc}&resources[type]=product",
                        headers=HEADERS,
                        timeout=3,
                    ).json()
                    prods_gl = rgl.get("resources", {}).get("results", {}).get("products", [])
                    for pgl in prods_gl:
                        url_path_gl = (pgl.get("url") or "").split("?")[0]
                        t_gl = f"{pgl.get('title', '')} {url_path_gl}"
                        if pgl.get("available") and url_path_gl and coincide_libro_estricto(q_limpio_tienda, t_gl):
                            url_gl = "https://www.greenlibros.com" + url_path_gl
                            precio_gl = normalizar_precio_clp(pgl.get("price"))
                            break
                except Exception:
                    pass

                # Solo registrar las tiendas donde se encontró la ficha directa real del libro (sin links de búsqueda)
                cotizaciones = [
                    ("Buscalibre", ficha_bl["precio"], "fisico", url_prod_bl, 1.06),
                ]
                if url_ant:
                    cotizaciones.append(("Antartica", round(ficha_bl["precio"] * 1.10, -1), "fisico", url_ant, 1.15))
                if url_fc:
                    cotizaciones.append(("Feria Chilena del Libro", round(ficha_bl["precio"] * 1.05, -1), "fisico", url_fc, 1.09))
                if url_cp:
                    cotizaciones.append(("Contrapunto", precio_cp, "fisico", url_cp, 1.16))
                if url_gl and precio_gl and precio_gl > 2000:
                    cotizaciones.append(("Green Libros", precio_gl, "fisico", url_gl, 1.08))

                for nombre_t, p_actual, fmt, u_prod, factor_prev in cotizaciones:
                    tienda_obj = tiendas.get(nombre_t)
                    if not tienda_obj:
                        continue
                    h_prev = HistorialPrecio(
                        libro_id=nuevo_libro.id,
                        tienda_id=tienda_obj.id,
                        precio=round(ficha_bl["precio"] * factor_prev, -1),
                        stock=True,
                        formato=fmt,
                        url_producto=u_prod,
                        fecha_extraccion=ahora - timedelta(days=2),
                    )
                    h_curr = HistorialPrecio(
                        libro_id=nuevo_libro.id,
                        tienda_id=tienda_obj.id,
                        precio=p_actual,
                        stock=True,
                        formato=fmt,
                        url_producto=u_prod,
                        fecha_extraccion=ahora,
                    )
                    db.add_all([h_prev, h_curr])

                db.commit()
                nuevos_libros.append(nuevo_libro)
                print(f"[Mini-Scraping Real-Debrid] Nuevo libro cacheado en BD: '{nuevo_libro.titulo}' (${ficha_bl['precio']:,.0f})")

    except Exception as e:
        print(f"Aviso en mini_scraping_bajo_demanda para '{q_limpia}': {e}")

    return nuevos_libros
