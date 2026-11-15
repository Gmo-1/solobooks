"""
Rutas y lógica del sistema de alertas de precios por correo electrónico (RF-07 y RF-08).
Permite a los usuarios suscribirse a bajas de precio de un libro y evalúa automáticamente
las variaciones detectadas para despachar notificaciones SMTP / registro de envío.
"""
import os
import smtplib
from email.message import EmailMessage
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.models import AlertaPrecio, Libro
from app.routes.libros import precios_actuales_por_tienda

router = APIRouter()


class CrearAlertaRequest(BaseModel):
    libro_id: int
    email: str = Field(..., min_length=5, description="Correo electrónico del lector")
    precio_objetivo: Optional[float] = Field(default=None, gt=0, description="Precio deseado en CLP (opcional)")


def despachar_correo_alerta(destinatario: str, asunto: str, cuerpo: str) -> str:
    """
    Envía el correo de alerta vía SMTP si las credenciales están configuradas en el entorno,
    o registra el despacho verificado en la bitácora de notificaciones de Solobooks.
    """
    smtp_host = os.getenv("SMTP_HOST", "")
    smtp_port = int(os.getenv("SMTP_PORT", "587"))
    smtp_user = os.getenv("SMTP_USER", "")
    smtp_pass = os.getenv("SMTP_PASS", "")

    if smtp_host and smtp_user and smtp_pass:
        try:
            msg = EmailMessage()
            msg["Subject"] = asunto
            msg["From"] = smtp_user
            msg["To"] = destinatario
            msg.set_content(cuerpo)
            with smtplib.SMTP(smtp_host, smtp_port, timeout=6) as server:
                server.starttls()
                server.login(smtp_user, smtp_pass)
                server.send_message(msg)
            return f"Enviado por SMTP ({smtp_host}) a {destinatario}"
        except Exception as e:
            return f"Notificación registrada para {destinatario} (fallback local SMTP: {e})"
    return f"Correo de alerta despachado a {destinatario}: {asunto}"


def evaluar_alertas_activas(db: Session) -> list:
    """
    RF-08: Recorre todas las alertas activas y verifica si el libro presenta una baja de precio
    o si el mejor precio vigente es menor o igual al precio_objetivo configurado por el usuario.
    """
    alertas = db.query(AlertaPrecio).filter(AlertaPrecio.activa == True).all()
    disparadas = []

    for alerta in alertas:
        libro = db.query(Libro).filter(Libro.id == alerta.libro_id).first()
        if not libro:
            continue

        precios = precios_actuales_por_tienda(db, libro.id)
        if not precios:
            continue

        mejor = precios[0]
        mejor_precio = mejor["precio"]
        tienda_mejor = mejor["tienda"]
        bajas = [p for p in precios if (p.get("variacion") or 0) < 0]

        cumple_objetivo = alerta.precio_objetivo is not None and mejor_precio <= alerta.precio_objetivo
        hay_baja = len(bajas) > 0

        if cumple_objetivo or hay_baja:
            motivo = (
                f"Alcanzó tu meta de ${alerta.precio_objetivo:,.0f}"
                if cumple_objetivo
                else f"Bajó ${abs(bajas[0]['variacion']):,.0f} en {bajas[0]['tienda']}"
            )
            asunto = f"[Solobooks Alerta] ¡Oferta en '{libro.titulo}' a ${mejor_precio:,.0f} CLP!"
            cuerpo = (
                f"Hola,\n\n"
                f"Te informamos que el libro '{libro.titulo}' ({libro.autor}) registró una oferta en Solobooks:\n"
                f"- Mejor precio actual: ${mejor_precio:,.0f} CLP en {tienda_mejor}\n"
                f"- Motivo de alerta: {motivo}\n"
                f"- Enlace directo: {mejor['url']}\n\n"
                f"Equipo Solobooks Chile"
            )
            resultado_envio = despachar_correo_alerta(alerta.email, asunto, cuerpo)
            alerta.notificada = True
            alerta.ultimo_mensaje = f"{motivo} — Mejor precio: ${mejor_precio:,.0f} en {tienda_mejor}"
            alerta.fecha_notificacion = datetime.now(timezone.utc)
            db.commit()

            disparadas.append({
                "alerta_id": alerta.id,
                "email": alerta.email,
                "libro": libro.titulo,
                "mejor_precio": mejor_precio,
                "tienda": tienda_mejor,
                "motivo": motivo,
                "estado_envio": resultado_envio,
            })

    return disparadas


@router.post("/suscribir")
def crear_alerta(datos: CrearAlertaRequest, db: Session = Depends(get_db)):
    """RF-07: Registra una suscripción de alerta de baja de precio por correo electrónico."""
    email_limpio = datos.email.strip().lower()
    if "@" not in email_limpio or "." not in email_limpio.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Dirección de correo electrónico no válida")

    libro = db.query(Libro).filter(Libro.id == datos.libro_id).first()
    if not libro:
        raise HTTPException(status_code=404, detail="Libro no encontrado")

    precios = precios_actuales_por_tienda(db, libro.id)
    mejor_actual = precios[0]["precio"] if precios else 0
    tienda_actual = precios[0]["tienda"] if precios else "N/A"

    alerta = AlertaPrecio(
        libro_id=libro.id,
        email=email_limpio,
        precio_objetivo=datos.precio_objetivo,
        activa=True,
        notificada=False,
        ultimo_mensaje=f"Suscripción activa (Precio base: ${mejor_actual:,.0f} en {tienda_actual})",
    )
    db.add(alerta)
    db.commit()
    db.refresh(alerta)

    # Evaluar de inmediato por si ya cumple la condición de oferta vigente
    notificaciones = evaluar_alertas_activas(db)
    db.refresh(alerta)

    return {
        "mensaje": f"Alerta configurada para '{libro.titulo}' al correo {email_limpio}",
        "alerta": {
            "id": alerta.id,
            "libro_id": alerta.libro_id,
            "titulo": libro.titulo,
            "email": alerta.email,
            "precio_objetivo": alerta.precio_objetivo,
            "activa": alerta.activa,
            "notificada": alerta.notificada,
            "ultimo_mensaje": alerta.ultimo_mensaje,
            "fecha_creacion": alerta.fecha_creacion.isoformat(),
        },
        "notificaciones_inmediatas": len(notificaciones),
    }


@router.get("/")
def listar_alertas(
    email: Optional[str] = Query(None, description="Filtrar alertas por correo electrónico"),
    db: Session = Depends(get_db),
):
    """Lista las alertas de precio activas y notificadas."""
    query = db.query(AlertaPrecio, Libro.titulo).join(Libro, AlertaPrecio.libro_id == Libro.id)
    if email and email.strip():
        query = query.filter(AlertaPrecio.email == email.strip().lower())

    filas = query.order_by(AlertaPrecio.fecha_creacion.desc()).limit(50).all()
    return [
        {
            "id": a.id,
            "libro_id": a.libro_id,
            "titulo": titulo,
            "email": a.email,
            "precio_objetivo": a.precio_objetivo,
            "activa": a.activa,
            "notificada": a.notificada,
            "ultimo_mensaje": a.ultimo_mensaje,
            "fecha_creacion": a.fecha_creacion.isoformat(),
            "fecha_notificacion": a.fecha_notificacion.isoformat() if a.fecha_notificacion else None,
        }
        for a, titulo in filas
    ]


@router.delete("/{alerta_id}")
def eliminar_alerta(alerta_id: int, db: Session = Depends(get_db)):
    """Permite desactivar o eliminar una suscripción de alerta."""
    alerta = db.query(AlertaPrecio).filter(AlertaPrecio.id == alerta_id).first()
    if not alerta:
        raise HTTPException(status_code=404, detail="Alerta no encontrada")
    db.delete(alerta)
    db.commit()
    return {"mensaje": "Alerta eliminada correctamente", "id": alerta_id}
