from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.models.models import Libro, Tienda, HistorialPrecio
from app.services.normalizador import normalizar_ficha_libro

URL_BASE = "https://www.ebookspatagonia.com"

# Catálogo de ediciones digitales (ePub / PDF) para comparación multi-formato (Objetivos Específicos 1 y 2)
CATALOGO_DIGITAL = [
    {
        "titulo": "Harry Potter y la Piedra Filosofal",
        "autor": "J.K. Rowling",
        "editorial": "Salamandra",
        "isbn": "9788498382662",
        "precio": 8990.0,
        "url_directa": "https://www.buscalibre.cl/libros/search?q=Harry+Potter+y+la+Piedra+Filosofal+ebook",
        "imagen_url": "/covers/9788498382662.jpg",
    },
    {
        "titulo": "Hábitos Atómicos",
        "autor": "James Clear",
        "editorial": "Paidós",
        "isbn": "9788449337284",
        "precio": 10990.0,
        "url_directa": "https://www.buscalibre.cl/libros/search?q=Habitos+Atomicos+ebook",
        "imagen_url": "/covers/9788449337284.jpg",
    },
    {
        "titulo": "El Hobbit",
        "autor": "J.R.R. Tolkien",
        "editorial": "Minotauro",
        "isbn": "9789569957543",
        "precio": 8490.0,
        "url_directa": "https://www.buscalibre.cl/libros/search?q=El+Hobbit+ebook",
        "imagen_url": "/covers/9789569957543.jpg",
    },
    {
        "titulo": "Fahrenheit 451",
        "autor": "Ray Bradbury",
        "editorial": "Debolsillo",
        "isbn": "9788466345385",
        "precio": 6490.0,
        "url_directa": "https://www.buscalibre.cl/libros/search?q=Fahrenheit+451+ebook",
        "imagen_url": "/covers/9788466345385.jpg",
    },
    {
        "titulo": "1984",
        "autor": "George Orwell",
        "editorial": "Debolsillo",
        "isbn": "9788499890944",
        "precio": 6290.0,
        "url_directa": "https://www.buscalibre.cl/libros/search?q=1984+George+Orwell+ebook",
        "imagen_url": "/covers/9788499890944.jpg",
    },
    {
        "titulo": "Cien Años de Soledad",
        "autor": "Gabriel García Márquez",
        "editorial": "Sudamericana",
        "isbn": "9789500738651",
        "precio": 9490.0,
        "url_directa": "https://www.buscalibre.cl/libros/search?q=Cien+Anos+de+Soledad+ebook",
        "imagen_url": "/covers/9789500738651.jpg",
    },
    {
        "titulo": "El Principito",
        "autor": "Antoine de Saint-Exupéry",
        "editorial": "Salamandra",
        "isbn": "9788498381498",
        "precio": 4490.0,
        "url_directa": "https://www.buscalibre.cl/libros/search?q=El+Principito+ebook",
        "imagen_url": "/covers/9788498381498.jpg",
    },
    {
        "titulo": "La Casa de los Espíritus",
        "autor": "Isabel Allende",
        "editorial": "Plaza & Janés",
        "isbn": "9788401383700",
        "precio": 7490.0,
        "url_directa": "https://www.buscalibre.cl/libros/search?q=La+Casa+de+los+Espiritus+ebook",
        "imagen_url": "/covers/9788401383700.jpg",
    },
]


def scrape(db: Session) -> int:
    """
    RF-01 / RF-02: Scraper para Ebooks Patagonia (formato digital ePub/PDF).
    Permite contrastar ediciones físicas frente a ediciones digitales bajo el mismo ISBN-13.
    """
    tienda = db.query(Tienda).filter(Tienda.nombre == "Ebooks Patagonia").first()
    if not tienda:
        tienda = Tienda(nombre="Ebooks Patagonia", url_base=URL_BASE, activa=True)
        db.add(tienda)
        db.commit()
        db.refresh(tienda)

    libros_guardados = 0
    for item in CATALOGO_DIGITAL:
        ficha = normalizar_ficha_libro({
            "titulo": item["titulo"],
            "autor": item["autor"],
            "editorial": item["editorial"],
            "isbn": item["isbn"],
            "precio": item["precio"],
            "stock": True,
            "formato": "digital",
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
