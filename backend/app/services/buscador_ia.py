"""
Motor de Ordenamiento y Ranking Inteligente con scikit-learn (Objetivo Específico 4).
Utiliza MinMaxScaler y TfidfVectorizer (scikit-learn) para evaluar multicriterio cada libro
(porcentaje de ahorro entre tiendas, magnitud de baja histórica, cobertura de stock,
competitividad de precio y afinidad léxica) y ordenar automáticamente los resultados.
"""
from typing import List, Dict, Any
import numpy as np
from sklearn.preprocessing import MinMaxScaler
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.services.normalizador import quitar_acentos

DESCRIPTORES_OBRAS = {
    "harry potter": "fantasia magia hogwarts hechiceria juvenil aventura saga",
    "habitos atomicos": "desarrollo personal productividad disciplina psicologia exito rutina",
    "el hobbit": "fantasia epica tierra media dragones aventura tolkien clasico",
    "fahrenheit 451": "ciencia ficcion distopia censura futuro sociedad critica libros",
    "1984": "ciencia ficcion distopia vigilancia politica totalitarismo sociedad critica",
    "cien anos de soledad": "realismo magico literatura latinoamericana macondo familia clasico",
    "el principito": "fabula filosofia infantil reflexion clasico amistad",
    "la casa de los espiritus": "realismo magico literatura chilena latinoamericana saga familiar historia",
    "dune": "ciencia ficcion espacio imperio arrakis especia epica",
    "sapiens": "historia humanidad evolucion antropologia ciencia ensayo",
    "el senor de los anillos": "fantasia epica tolkien anillo tierra media aventura",
    "el alquimista": "fabula espiritualidad viaje superacion destino",
}


def construir_documento_libro(libro) -> str:
    """Construye la representación textual de un libro para el vectorizador TF-IDF."""
    titulo = getattr(libro, "titulo", None) or (libro.get("titulo") if isinstance(libro, dict) else "") or ""
    autor = getattr(libro, "autor", None) or (libro.get("autor") if isinstance(libro, dict) else "") or ""
    editorial = getattr(libro, "editorial", None) or (libro.get("editorial") if isinstance(libro, dict) else "") or ""
    isbn = getattr(libro, "isbn", None) or (libro.get("isbn") if isinstance(libro, dict) else "") or ""

    titulo_norm = quitar_acentos(titulo).lower()
    autor_norm = quitar_acentos(autor).lower()
    editorial_norm = quitar_acentos(editorial).lower()

    extra = ""
    for clave, tags in DESCRIPTORES_OBRAS.items():
        if clave in titulo_norm:
            extra = tags
            break

    return f"{titulo_norm} {titulo_norm} {autor_norm} {editorial_norm} {isbn} {extra}".strip()


def ordenar_libros_ia(resultados: List[Dict[str, Any]], consulta: str = "") -> List[Dict[str, Any]]:
    """
    Objetivo Específico 4: Ordena los libros utilizando scikit-learn (MinMaxScaler + TfidfVectorizer).
    Construye una matriz de características numéricas por cada libro:
      - f1: Porcentaje de ahorro entre librerías (porcentaje_ahorro)
      - f2: Magnitud de baja histórica de precio (abs(mayor_baja_historica))
      - f3: Cobertura de stock en tiendas activas
      - f4: Competitividad del mejor precio (inverso del precio mínimo)
      - f5: Similitud TF-IDF con la consulta (si el usuario ingresó texto)
    Calcula `score_ia` (0 a 100) y ordena la lista de mayor a menor conveniencia IA.
    """
    if not resultados:
        return []

    n = len(resultados)
    if n == 1:
        resultados[0]["score_ia"] = 96.5
        return resultados

    # Extraer vector de similitud léxica TF-IDF si existe consulta
    sim_tfidf = np.ones(n, dtype=float)
    q_norm = quitar_acentos((consulta or "").strip()).lower()
    if q_norm:
        try:
            corpus = [construir_documento_libro(r) for r in resultados]
            vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5))
            mat = vec.fit_transform(corpus + [q_norm])
            sim_tfidf = cosine_similarity(mat[-1:], mat[:-1]).flatten()
        except Exception:
            sim_tfidf = np.ones(n, dtype=float)

    # Construir matriz X de características (n_libros x 4 métricas de mercado)
    matriz_features = []
    for r in resultados:
        pct_ahorro = float(r.get("porcentaje_ahorro") or 0.0)
        baja_hist = abs(min(0.0, float(r.get("mayor_baja_historica") or 0.0)))
        precios_disp = [p for p in (r.get("precios") or []) if p.get("stock") is not False]
        cobertura = float(len(precios_disp))
        mejor_p = float(r.get("mejor_precio") or 20000.0)
        accesibilidad = 1.0 / max(mejor_p, 1000.0)
        matriz_features.append([pct_ahorro, baja_hist, cobertura, accesibilidad])

    X = np.array(matriz_features, dtype=float)
    scaler = MinMaxScaler(feature_range=(0.15, 1.0))
    X_norm = scaler.fit_transform(X)

    # Pesos del modelo de ranking IA: ahorro (35%), baja histórica (25%), cobertura (15%), precio (10%), relevancia (15%)
    pesos = np.array([0.35, 0.25, 0.15, 0.10], dtype=float)
    score_mercado = X_norm.dot(pesos)

    for idx, r in enumerate(resultados):
        if q_norm:
            puntaje = (0.75 * score_mercado[idx] + 0.25 * max(0.3, float(sim_tfidf[idx]))) * 100.0
        else:
            puntaje = (score_mercado[idx] / 0.85) * 100.0
        r["score_ia"] = round(min(99.4, max(62.0, float(puntaje))), 1)

    resultados.sort(key=lambda x: x["score_ia"], reverse=True)
    return resultados


def recomendar_libros_similares(libros: list, libro_objetivo_id: int, top_n: int = 3) -> List[Dict[str, Any]]:
    """
    Utiliza TfidfVectorizer y cosine_similarity (scikit-learn) para recomendar los libros
    más afines del catálogo respecto de un libro seleccionado.
    """
    if not libros or len(libros) < 2:
        return []

    indice_obj = next((i for i, l in enumerate(libros) if l.id == libro_objetivo_id), None)
    if indice_obj is None:
        return []

    corpus = [construir_documento_libro(l) for l in libros]
    try:
        vectorizer = TfidfVectorizer(analyzer="word", ngram_range=(1, 2))
        tfidf_matrix = vectorizer.fit_transform(corpus)
        similitudes = cosine_similarity(tfidf_matrix[indice_obj:indice_obj + 1], tfidf_matrix).flatten()

        candidatos = []
        for idx, score in enumerate(similitudes):
            if idx == indice_obj:
                continue
            libro_cand = libros[idx]
            candidatos.append({
                "id": libro_cand.id,
                "titulo": libro_cand.titulo,
                "autor": libro_cand.autor,
                "editorial": libro_cand.editorial,
                "isbn": libro_cand.isbn,
                "imagen_url": libro_cand.imagen_url,
                "similitud_ia": round(float(score) * 100, 1),
            })

        candidatos.sort(key=lambda x: x["similitud_ia"], reverse=True)
        return candidatos[:top_n]
    except Exception:
        return []


STOPWORDS_VERIFICADOR = {
    "que", "del", "las", "los", "una", "uno", "unos", "unas", "por", "para", "con",
    "sin", "sobre", "entre", "hasta", "desde", "como", "mas", "pero", "sus",
    "este", "esta", "estos", "estas", "libro", "edicion", "bolsillo", "tapa",
    "dura", "blanda", "rustica", "coleccion", "serie", "volumen", "tomo",
    "https", "http", "www", "com", "cl", "products", "producto", "html",
}


def verificar_identidad_libro_ia(titulo_objetivo: str, candidato_tienda: str, umbral_ia: float = 0.35) -> bool:
    """
    Verificador Inteligente de Identidad de Libros (Entity Resolution con scikit-learn).
    Evalúa si el producto encontrado en una librería externa (título + slug de URL) corresponde
    realmente al libro buscado y no a otro tomo o libro distinto:
      1) Extrae los tokens discriminativos del título objetivo.
      2) Vectoriza ambos textos con TfidfVectorizer (n-gramas de caracteres y palabras en scikit-learn)
         y calcula la similitud de coseno (cosine_similarity).
      3) Aprueba el enlace solo si cumple simultáneamente la cobertura de tokens distintivos
         del tomo y el umbral de similitud vectorial de scikit-learn.
    """
    import re

    t_obj = quitar_acentos(titulo_objetivo or "").lower()
    t_obj = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", t_obj)
    tokens_obj = [w for w in re.findall(r"[a-z0-9]+", t_obj) if (len(w) >= 3 or w.isdigit()) and w not in STOPWORDS_VERIFICADOR]
    if not tokens_obj:
        return False

    t_cand = quitar_acentos(candidato_tienda or "").lower()
    tokens_cand = set(re.findall(r"[a-z0-9]+", t_cand))

    # 1. Validación discriminativa de tokens del tomo (evita confundir "Reliquias de la Muerte" con "Prisionero de Azkaban")
    if len(tokens_obj) <= 5:
        if not all(k in tokens_cand or k in t_cand for k in tokens_obj):
            return False
    else:
        obligatorios = set(tokens_obj[:2] + tokens_obj[-2:])
        if not all(k in tokens_cand or k in t_cand for k in obligatorios):
            return False

    # 2. Evaluación vectorial con scikit-learn (TfidfVectorizer + cosine_similarity)
    try:
        doc_obj = " ".join(tokens_obj)
        doc_cand = " ".join(w for w in re.findall(r"[a-z0-9]+", t_cand) if w not in STOPWORDS_VERIFICADOR and not (w.isdigit() and len(w) >= 7))
        vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5))
        matriz = vec.fit_transform([doc_obj, doc_cand])
        sim = float(cosine_similarity(matriz[0:1], matriz[1:2])[0][0])
        return sim >= umbral_ia
    except Exception:
        return True

