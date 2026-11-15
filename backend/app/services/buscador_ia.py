"""
Motor de Búsqueda y Recomendación Inteligente con scikit-learn (Objetivo Específico 4).
Utiliza vectorización TF-IDF (n-gramas de palabras y caracteres) y similitud del coseno
para ofrecer búsqueda tolerante a errores tipográficos y sugerencias de libros similares.
"""
from typing import List, Dict, Any
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.services.normalizador import quitar_acentos

# Descriptores semánticos por obra para enriquecer el corpus TF-IDF
DESCRIPTORES_OBRAS = {
    "harry potter": "fantasia magia hogwarts hechiceria juvenil aventura saga",
    "habitos atomicos": "desarrollo personal productividad disciplina psicologia exito rutina",
    "el hobbit": "fantasia epica tierra media dragones aventura tolkien clasico",
    "fahrenheit 451": "ciencia ficcion distopia censura futuro sociedad critica libros",
    "1984": "ciencia ficcion distopia vigilancia politica totalitarismo sociedad critica",
    "cien anos de soledad": "realismo magico literatura latinoamericana macondo familia clasico",
    "el principito": "fabula filosofia infantil reflexion clasico amistad",
    "la casa de los espiritus": "realismo magico literatura chilena latinoamericana saga familiar historia",
}


def construir_documento_libro(libro) -> str:
    """Construye la representación textual enriquecida de un libro para el vectorizador TF-IDF."""
    titulo_norm = quitar_acentos(libro.titulo or "").lower()
    autor_norm = quitar_acentos(libro.autor or "").lower()
    editorial_norm = quitar_acentos(libro.editorial or "").lower()
    isbn_norm = (libro.isbn or "").strip()

    extra = ""
    for clave, tags in DESCRIPTORES_OBRAS.items():
        if clave in titulo_norm:
            extra = tags
            break

    # Repetimos título y autor para darles mayor peso en el espacio vectorial TF-IDF
    return f"{titulo_norm} {titulo_norm} {autor_norm} {editorial_norm} {isbn_norm} {extra}".strip()


def rankear_por_similitud_ia(libros: list, consulta: str, umbral: float = 0.08) -> List[Dict[str, Any]]:
    """
    Evalúa la similitud del coseno entre la consulta del usuario y el catálogo usando
    TfidfVectorizer con n-gramas de caracteres (tolerante a errores tipográficos) y palabras.
    Retorna una lista de diccionarios [{"libro": Libro, "score_ia": float}].
    """
    if not libros or not consulta or not consulta.strip():
        return [{"libro": l, "score_ia": 1.0} for l in libros]

    q_norm = quitar_acentos(consulta.strip()).lower()
    corpus = [construir_documento_libro(l) for l in libros]

    try:
        # Vectorizador híbrido: n-gramas de caracteres (3 a 5) para tolerancia a typos + palabras
        vec_char = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5))
        matriz_char = vec_char.fit_transform(corpus + [q_norm])
        sim_char = cosine_similarity(matriz_char[-1:], matriz_char[:-1]).flatten()

        vec_word = TfidfVectorizer(analyzer="word", ngram_range=(1, 2))
        matriz_word = vec_word.fit_transform(corpus + [q_norm])
        sim_word = cosine_similarity(matriz_word[-1:], matriz_word[:-1]).flatten()

        resultados = []
        for idx, libro in enumerate(libros):
            score = float(0.55 * sim_word[idx] + 0.45 * sim_char[idx])
            # Coincidencia exacta de subcadena recibe bonificación directa
            doc_texto = corpus[idx]
            if q_norm in doc_texto:
                score = max(score, 0.85)
            if score >= umbral:
                resultados.append({"libro": libro, "score_ia": round(score, 4)})

        resultados.sort(key=lambda x: x["score_ia"], reverse=True)
        return resultados
    except Exception:
        return [{"libro": l, "score_ia": 1.0} for l in libros]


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
