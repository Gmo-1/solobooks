"""
Módulo de Web Scraping de Solobooks.

Cada tienda tiene su propio archivo scraper que implementa la función
`scrape(db)` para extraer los datos de libros y guardarlos en la BD.
"""
from sqlalchemy.orm import Session
from app.scrapers.buscalibre import scrape as scrape_buscalibre
from app.scrapers.antartica import scrape as scrape_antartica
from app.scrapers.feria_chilena import scrape as scrape_feria_chilena
from app.scrapers.contrapunto import scrape as scrape_contrapunto
from app.scrapers.ebooks_patagonia import scrape as scrape_ebooks_patagonia


def ejecutar_todos(db: Session) -> dict:
    """Ejecuta todos los scrapers activos de las 5 librerías chilenas y retorna un resumen."""
    resultados = {}

    scrapers = {
        "Buscalibre": scrape_buscalibre,
        "Antartica": scrape_antartica,
        "Feria Chilena del Libro": scrape_feria_chilena,
        "Contrapunto": scrape_contrapunto,
        "Apple Books Chile": scrape_ebooks_patagonia,
    }

    for nombre, scraper_fn in scrapers.items():
        try:
            cantidad = scraper_fn(db)
            resultados[nombre] = {
                "estado": "exitoso",
                "libros_extraidos": cantidad,
            }
        except Exception as e:
            resultados[nombre] = {
                "estado": "error",
                "mensaje": str(e),
            }

    return {
        "mensaje": "Scraping completado",
        "resultados": resultados,
    }
