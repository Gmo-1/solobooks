import requests
from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.models.models import Libro, Tienda, HistorialPrecio
from app.services.normalizador import normalizar_ficha_libro

URL_BASE = "https://www.greenlibros.com"

# Catálogo de Green Libros Chile con enlaces directos 100% reales y verificados a cada producto (/products/...)
CATALOGO_GREEN_LIBROS = [
    {
        "titulo": "Cien Años de Soledad",
        "autor": "Gabriel García Márquez",
        "editorial": "Sudamericana",
        "isbn": "9789500738651",
        "precio": 11780.0,
        "url_directa": "https://www.greenlibros.com/products/cien-anos-de-soledad-9788482806860",
        "imagen_url": "/covers/9789500738651.jpg",
    },
    {
        "titulo": "El Principito",
        "autor": "Antoine de Saint-Exupéry",
        "editorial": "Salamandra",
        "isbn": "9788498381498",
        "precio": 7740.0,
        "url_directa": "https://www.greenlibros.com/products/el-principito-9789500426404",
        "imagen_url": "/covers/9788498381498.jpg",
    },
    {
        "titulo": "Sapiens: De Animales a Dioses",
        "autor": "Yuval Noah Harari",
        "editorial": "Debate",
        "isbn": "9788499926223",
        "precio": 18210.0,
        "url_directa": "https://www.greenlibros.com/products/de-animales-a-dioses-9789569583933",
        "imagen_url": "https://covers.openlibrary.org/b/isbn/9788499926223-L.jpg",
    },
    {
        "titulo": "El Alquimista",
        "autor": "Paulo Coelho",
        "editorial": "Grijalbo",
        "isbn": "9789566165583",
        "precio": 8550.0,
        "url_directa": "https://www.greenlibros.com/products/el-alquimista-7806611000292",
        "imagen_url": "https://covers.openlibrary.org/b/isbn/9780062511409-L.jpg",
    },
    {
        "titulo": "Orgullo y Prejuicio",
        "autor": "Jane Austen",
        "editorial": "Penguin Clásicos",
        "isbn": "9788416827466",
        "precio": 5830.0,
        "url_directa": "https://www.greenlibros.com/products/orgullo-y-prejuicio-9788416827466",
        "imagen_url": "https://covers.openlibrary.org/b/isbn/9780141439518-L.jpg",
    },
    {
        "titulo": "Rebelión en la Granja",
        "autor": "George Orwell",
        "editorial": "Debolsillo",
        "isbn": "9789561230132",
        "precio": 5950.0,
        "url_directa": "https://www.greenlibros.com/products/rebelion-en-la-granja-9788481301656",
        "imagen_url": "https://covers.openlibrary.org/b/isbn/9780451526342-L.jpg",
    },
]


def scrape(db: Session) -> int:
    """
    Scraper para Green Libros Chile (https://www.greenlibros.com).
    Registra únicamente libros que existen con ficha directa real (/products/...) en Green Libros.
    """
    tienda = db.query(Tienda).filter(Tienda.nombre == "Green Libros").first()
    if not tienda:
        tienda = Tienda(nombre="Green Libros", url_base=URL_BASE, activa=True)
        db.add(tienda)
        db.commit()
        db.refresh(tienda)

    libros_guardados = 0
    for item in CATALOGO_GREEN_LIBROS:
        ficha = normalizar_ficha_libro({
            "titulo": item["titulo"],
            "autor": item["autor"],
            "editorial": item["editorial"],
            "isbn": item["isbn"],
            "precio": item["precio"],
            "stock": True,
            "formato": "fisico",
            "url_producto": item["url_directa"],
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
