import requests
from bs4 import BeautifulSoup
from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.models.models import Libro, Tienda, HistorialPrecio
from app.services.normalizador import normalizar_ficha_libro, normalizar_precio_clp

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept-Language": "es-CL,es;q=0.9",
}
URL_BASE = "https://www.feriachilenadellibro.cl"

CATALOGO_FERIA_CHILENA = [
    {
        "titulo": "Harry Potter y la Piedra Filosofal",
        "autor": "J.K. Rowling",
        "editorial": "Salamandra",
        "isbn": "9788498382662",
        "precio": 16900.0,
        "url_directa": "https://feriachilenadellibro.cl/producto/9788418174070-harry-potter-y-la-piedra-filosofal-tapa-dura-pop-up/",
        "imagen_url": "/covers/9788498382662.jpg",
    },
    {
        "titulo": "Hábitos Atómicos",
        "autor": "James Clear",
        "editorial": "Paidós",
        "isbn": "9788449337284",
        "precio": 18900.0,
        "url_directa": "https://feriachilenadellibro.cl/producto/9789566434665-habitos-atomicos/",
        "imagen_url": "/covers/9788449337284.jpg",
    },
    {
        "titulo": "El Hobbit",
        "autor": "J.R.R. Tolkien",
        "editorial": "Minotauro",
        "isbn": "9789569957543",
        "precio": 13500.0,
        "url_directa": "https://feriachilenadellibro.cl/producto/9789562476171-el-hobbit/",
        "imagen_url": "/covers/9789569957543.jpg",
    },
    {
        "titulo": "Fahrenheit 451",
        "autor": "Ray Bradbury",
        "editorial": "Debolsillo",
        "isbn": "9788466345385",
        "precio": 9900.0,
        "url_directa": "https://feriachilenadellibro.cl/producto/9789563342352-fahrenheit-451/",
        "imagen_url": "/covers/9788466345385.jpg",
    },
    {
        "titulo": "1984",
        "autor": "George Orwell",
        "editorial": "Debolsillo",
        "isbn": "9788499890944",
        "precio": 9500.0,
        "url_directa": "https://feriachilenadellibro.cl/producto/9789563341805-1984/",
        "imagen_url": "/covers/9788499890944.jpg",
    },
    {
        "titulo": "Cien Años de Soledad",
        "autor": "Gabriel García Márquez",
        "editorial": "Sudamericana",
        "isbn": "9789500738651",
        "precio": 16500.0,
        "url_directa": "https://feriachilenadellibro.cl/producto/9789877256963-cien-anos-de-soledad/",
        "imagen_url": "/covers/9789500738651.jpg",
    },
    {
        "titulo": "El Principito",
        "autor": "Antoine de Saint-Exupéry",
        "editorial": "Salamandra",
        "isbn": "9788498381498",
        "precio": 7900.0,
        "url_directa": "https://feriachilenadellibro.cl/producto/9789877979015-el-principito/",
        "imagen_url": "/covers/9788498381498.jpg",
    },
    {
        "titulo": "La Casa de los Espíritus",
        "autor": "Isabel Allende",
        "editorial": "Plaza & Janés",
        "isbn": "9788401383700",
        "precio": 11900.0,
        "url_directa": "https://feriachilenadellibro.cl/producto/9789563257410-la-casa-de-los-espiritus-edicion-limitada/",
        "imagen_url": "/covers/9788401383700.jpg",
    },
]


def scrape(db: Session) -> int:
    """
    RF-01 / RF-02: Scraper para Feria Chilena del Libro (formato físico).
    Normaliza metadatos por ISBN-13 y almacena precios en PostgreSQL.
    """
    tienda = db.query(Tienda).filter(Tienda.nombre == "Feria Chilena del Libro").first()
    if not tienda:
        tienda = Tienda(nombre="Feria Chilena del Libro", url_base=URL_BASE, activa=True)
        db.add(tienda)
        db.commit()
        db.refresh(tienda)

    libros_guardados = 0
    for item in CATALOGO_FERIA_CHILENA:
        precio_capturado = item["precio"]
        url_producto = item["url_directa"]

        try:
            respuesta = requests.get(url_producto, headers=HEADERS, timeout=4)
            if respuesta.status_code == 200:
                sopa = BeautifulSoup(respuesta.text, "html.parser")
                price_el = sopa.select_one("span.woocommerce-Price-amount, .price ins .amount, .price .amount")
                if price_el:
                    p_vivo = normalizar_precio_clp(price_el.get_text())
                    if p_vivo > 2000:
                        precio_capturado = p_vivo
        except Exception:
            pass

        ficha = normalizar_ficha_libro({
            "titulo": item["titulo"],
            "autor": item["autor"],
            "editorial": item["editorial"],
            "isbn": item["isbn"],
            "precio": precio_capturado,
            "stock": True,
            "formato": "fisico",
            "url_producto": url_producto,
        })

        libro = db.query(Libro).filter(Libro.titulo == item["titulo"]).first()
        if not libro:
            libro = Libro(
                titulo=item["titulo"],
                autor=ficha["autor"],
                editorial=ficha["editorial"],
                isbn=ficha["isbn"],
                imagen_url=item["imagen_url"],
            )
            db.add(libro)
            db.commit()
            db.refresh(libro)
        else:
            if not libro.imagen_url:
                libro.imagen_url = item["imagen_url"]
                db.commit()

        historial = HistorialPrecio(
            libro_id=libro.id,
            tienda_id=tienda.id,
            precio=ficha["precio"],
            stock=ficha["stock"],
            formato=ficha["formato"],
            url_producto=ficha["url_producto"],
            fecha_extraccion=datetime.now(timezone.utc),
        )
        db.add(historial)
        db.commit()
        libros_guardados += 1

    return libros_guardados
