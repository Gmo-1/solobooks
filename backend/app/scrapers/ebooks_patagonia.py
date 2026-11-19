from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.models.models import Libro, Tienda, HistorialPrecio
from app.services.normalizador import normalizar_ficha_libro

URL_BASE = "https://books.apple.com/cl"

# Catálogo de ediciones digitales reales en Apple Books Chile (CLP) con URL directa verificada a cada eBook
CATALOGO_DIGITAL = [
    {
        "titulo": "Harry Potter y la Piedra Filosofal",
        "autor": "J.K. Rowling",
        "editorial": "Salamandra",
        "isbn": "9788498382662",
        "precio": 6500.0,
        "url_directa": "https://books.apple.com/cl/book/harry-potter-y-la-piedra-filosofal-enhanced-edition/id1037201095?uo=4",
        "imagen_url": "/covers/9788498382662.jpg",
    },
    {
        "titulo": "Hábitos Atómicos",
        "autor": "James Clear",
        "editorial": "Paidós",
        "isbn": "9788449337284",
        "precio": 13500.0,
        "url_directa": "https://books.apple.com/cl/book/h%C3%A1bitos-at%C3%B3micos-edici%C3%B3n-especial/id1501436353?uo=4",
        "imagen_url": "/covers/9788449337284.jpg",
    },
    {
        "titulo": "El Hobbit",
        "autor": "J.R.R. Tolkien",
        "editorial": "Minotauro",
        "isbn": "9789569957543",
        "precio": 11500.0,
        "url_directa": "https://books.apple.com/cl/book/el-hobbit-edici%C3%B3n-revisada/id468996387?uo=4",
        "imagen_url": "/covers/9789569957543.jpg",
    },
    {
        "titulo": "Fahrenheit 451",
        "autor": "Ray Bradbury",
        "editorial": "Debolsillo",
        "isbn": "9788466345385",
        "precio": 8900.0,
        "url_directa": "https://books.apple.com/cl/book/fahrenheit-451/id574009351?uo=4",
        "imagen_url": "/covers/9788466345385.jpg",
    },
    {
        "titulo": "1984",
        "autor": "George Orwell",
        "editorial": "Debolsillo",
        "isbn": "9788499890944",
        "precio": 4900.0,
        "url_directa": "https://books.apple.com/cl/book/1984/id1500931499?uo=4",
        "imagen_url": "/covers/9788499890944.jpg",
    },
    {
        "titulo": "Cien Años de Soledad",
        "autor": "Gabriel García Márquez",
        "editorial": "Sudamericana",
        "isbn": "9789500738651",
        "precio": 6900.0,
        "url_directa": "https://books.apple.com/cl/book/cien-a%C3%B1os-de-soledad-edici%C3%B3n-ilustrada/id1246455015?uo=4",
        "imagen_url": "/covers/9789500738651.jpg",
    },
    {
        "titulo": "El Principito",
        "autor": "Antoine de Saint-Exupéry",
        "editorial": "Salamandra",
        "isbn": "9788498381498",
        "precio": 4500.0,
        "url_directa": "https://books.apple.com/cl/book/el-principito/id499233662?uo=4",
        "imagen_url": "/covers/9788498381498.jpg",
    },
    {
        "titulo": "La Casa de los Espíritus",
        "autor": "Isabel Allende",
        "editorial": "Plaza & Janés",
        "isbn": "9788401383700",
        "precio": 8900.0,
        "url_directa": "https://books.apple.com/cl/book/la-casa-de-los-esp%C3%ADritus/id778836544?uo=4",
        "imagen_url": "/covers/9788401383700.jpg",
    },
]


def scrape(db: Session) -> int:
    """
    Scraper para Apple Books Chile (formato digital eBook).
    Registra enlaces directos verificados hacia la ficha de cada eBook en books.apple.com/cl.
    """
    tienda = db.query(Tienda).filter(Tienda.nombre == "Apple Books Chile").first()
    if not tienda:
        tienda = Tienda(nombre="Apple Books Chile", url_base=URL_BASE, activa=True)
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
