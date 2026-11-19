import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import './App.css';

const API_URL = 'http://localhost:8000';

// Iconos SVG limpios y profesionales
const IconSearch = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8"></circle>
    <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
  </svg>
);

const IconBook = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
  </svg>
);

const IconStore = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
    <polyline points="9 22 9 12 15 12 15 22"></polyline>
  </svg>
);

const IconTag = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path>
    <line x1="7" y1="7" x2="7.01" y2="7"></line>
  </svg>
);

const IconClock = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"></circle>
    <polyline points="12 6 12 12 16 14"></polyline>
  </svg>
);

const IconSync = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="23 4 23 10 17 10"></polyline>
    <polyline points="1 20 1 14 7 14"></polyline>
    <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
  </svg>
);

const IconEdit = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 20h9"></path>
    <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
  </svg>
);

const IconChart = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline>
  </svg>
);

const IconBell = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
    <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
  </svg>
);

const COLORES_TIENDA = {
  buscalibre: '#3b82f6',
  antartica: '#f59e0b',
  'feria chilena del libro': '#10b981',
  contrapunto: '#ec4899',
  'green libros': '#8b5cf6',
};

const obtenerClaseTienda = (nombre = '') => {
  const n = nombre.toLowerCase();
  if (n.includes('buscalibre')) return 'buscalibre';
  if (n.includes('antartica')) return 'antartica';
  if (n.includes('feria')) return 'feria';
  if (n.includes('contrapunto')) return 'contrapunto';
  if (n.includes('green') || n.includes('patagonia')) return 'patagonia';
  return 'buscalibre';
};

// Componente SVG de Gráfico de Evolución Histórica de Precios por Fechas (5 Tiendas)
const GraficoEvolucionPrecios = ({ seriesPorTienda, formatearPrecio }) => {
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');

  const tiendasTodas = Object.keys(seriesPorTienda || {});
  if (tiendasTodas.length === 0) return null;

  // Filtrar los puntos de cada tienda según el rango de fechas elegido por el usuario
  const seriesFiltradas = {};
  tiendasTodas.forEach((t) => {
    const pts = (seriesPorTienda[t] || []).filter((pt) => {
      if (!pt.fecha) return true;
      const isoDay = pt.fecha.slice(0, 10); // YYYY-MM-DD
      if (fechaDesde && isoDay < fechaDesde) return false;
      if (fechaHasta && isoDay > fechaHasta) return false;
      return true;
    });
    if (pts.length > 0) {
      seriesFiltradas[t] = pts;
    }
  });

  const tiendas = Object.keys(seriesFiltradas);
  const todosPuntos = [];
  const fechasEjeX = [];

  tiendas.forEach((t) => {
    (seriesFiltradas[t] || []).forEach((pt) => {
      todosPuntos.push(pt.precio);
    });
  });

  // Tomar la tienda con más lecturas para poblar las etiquetas de fechas reales en el eje X
  const tiendaRef = tiendas.reduce(
    (acc, t) => ((seriesFiltradas[t] || []).length > (seriesFiltradas[acc] || []).length ? t : acc),
    tiendas[0] || ''
  );
  (seriesFiltradas[tiendaRef] || []).forEach((pt) => {
    const d = pt.fecha ? new Date(pt.fecha) : null;
    const label = d && !isNaN(d)
      ? d.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric' })
      : 'Fecha';
    fechasEjeX.push(label);
  });

  const minVal = todosPuntos.length > 0 ? Math.min(...todosPuntos) : 5000;
  const maxVal = todosPuntos.length > 0 ? Math.max(...todosPuntos) : 25000;
  const paddingVal = Math.max(1500, Math.round((maxVal - minVal) * 0.22));
  const yMin = Math.max(0, minVal - paddingVal);
  const yMax = maxVal + paddingVal;

  const width = 700;
  const height = 250;
  const padLeft = 82;
  const padRight = 58;
  const padTop = 28;
  const padBottom = 44;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const maxLen = Math.max(fechasEjeX.length, 2);
  const getX = (idx, len) => {
    if (len <= 1) return padLeft + chartW / 2;
    return padLeft + (idx / (len - 1)) * chartW;
  };
  const getY = (precio) => {
    if (yMax === yMin) return padTop + chartH / 2;
    return padTop + chartH - ((precio - yMin) / (yMax - yMin)) * chartH;
  };

  const nivelesY = [yMin, Math.round((yMin + yMax) / 2), yMax];

  return (
    <div className="chart-container">
      <div className="chart-header-bar">
        <span className="chart-title">Evolución histórica de precios por fecha (CLP)</span>
        <div className="history-filters-bar" style={{ alignItems: 'center' }}>
          <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>Desde:</span>
          <input
            type="date"
            className="history-filter-input"
            value={fechaDesde}
            onChange={(e) => setFechaDesde(e.target.value)}
          />
          <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>Hasta:</span>
          <input
            type="date"
            className="history-filter-input"
            value={fechaHasta}
            onChange={(e) => setFechaHasta(e.target.value)}
          />
          {(fechaDesde || fechaHasta) && (
            <button
              type="button"
              className="btn-page"
              onClick={() => {
                setFechaDesde('');
                setFechaHasta('');
              }}
            >
              Ver todas las fechas
            </button>
          )}
        </div>
      </div>

      <div className="chart-legend" style={{ marginBottom: '0.55rem', flexWrap: 'wrap' }}>
        {tiendasTodas.map((t) => (
          <span key={t} className="legend-item">
            <span
              className="legend-dot"
              style={{ backgroundColor: COLORES_TIENDA[t.toLowerCase()] || '#10b981' }}
            ></span>
            {t}
          </span>
        ))}
      </div>

      {todosPuntos.length === 0 ? (
        <p style={{ textAlign: 'center', color: '#94a3b8', padding: '1.2rem 0', margin: 0 }}>
          No hay lecturas registradas en el rango de fechas seleccionado.
        </p>
      ) : (
        <svg viewBox={`0 0 ${width} ${height}`} className="price-history-svg">
          {nivelesY.map((val, i) => {
            const y = getY(val);
            return (
              <g key={i}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="rgba(148, 163, 184, 0.2)"
                  strokeDasharray="4 4"
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="#94a3b8"
                >
                  {formatearPrecio(val)}
                </text>
              </g>
            );
          })}

          {fechasEjeX.map((etiquetaFecha, idx) => {
            const x = getX(idx, fechasEjeX.length);
            return (
              <text
                key={idx}
                x={x}
                y={height - 10}
                textAnchor="middle"
                fontSize="11"
                fill="#94a3b8"
              >
                {etiquetaFecha}
              </text>
            );
          })}

          {tiendas.map((t, tIdx) => {
            const pts = seriesFiltradas[t] || [];
            const color = COLORES_TIENDA[t.toLowerCase()] || '#10b981';
            const coords = pts.map((pt, idx) => ({
              x: getX(idx, pts.length),
              y: getY(pt.precio),
              precio: pt.precio,
            }));
            const pointsStr = coords.map((c) => `${c.x},${c.y}`).join(' ');

            return (
              <g key={t}>
                {coords.length > 1 && (
                  <polyline
                    fill="none"
                    stroke={color}
                    strokeWidth="2.8"
                    points={pointsStr}
                  />
                )}
                {coords.map((c, idx) => (
                  <g key={idx}>
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r="4.5"
                      fill={color}
                      stroke="#0f172a"
                      strokeWidth="1.8"
                    />
                    {idx === coords.length - 1 && (
                      <text
                        x={c.x}
                        y={tIdx % 2 === 0 ? c.y - 9 : c.y + 16}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill={color}
                      >
                        {formatearPrecio(c.precio)}
                      </text>
                    )}
                  </g>
                ))}
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
};

function App() {
  const vistaInicial = new URLSearchParams(window.location.search).get('vista') === 'admin' ? 'admin' : 'catalogo';
  const [vistaActiva, setVistaActiva] = useState(vistaInicial);
  const [busqueda, setBusqueda] = useState(() => new URLSearchParams(window.location.search).get('q') || '');

  // Estados de filtrado y ordenamiento (RF-05 - ComboBox de Tienda + Selector de Formato)
  const [tiendaFiltro, setTiendaFiltro] = useState('todas');
  const [formatoFiltro, setFormatoFiltro] = useState('todos');
  const [precioMaxFiltro, setPrecioMaxFiltro] = useState('todos');
  const [soloOfertasFiltro, setSoloOfertasFiltro] = useState(false);
  const [ordenarPor, setOrdenarPor] = useState('relevancia');
  const [listaTiendas, setListaTiendas] = useState([]);

  const [libros, setLibros] = useState([]);
  const [origenBusqueda, setOrigenBusqueda] = useState('cache_bd');
  const [nuevosExtraidos, setNuevosExtraidos] = useState(0);
  const [cargandoLibros, setCargandoLibros] = useState(false);
  const [cargandoScraping, setCargandoScraping] = useState(false);
  const [mensajeScraping, setMensajeScraping] = useState(null);
  const [cambiosDetectados, setCambiosDetectados] = useState([]);

  // Estado para edición inline de precio vigente (libro_id + tienda_id)
  const [editando, setEditando] = useState(null);
  const [guardandoPrecio, setGuardandoPrecio] = useState(false);

  // Estado para consultar evolución e historial de precios de un libro + Filtros y Paginación
  const [historialActivo, setHistorialActivo] = useState(null);
  const [histTiendaFiltro, setHistTiendaFiltro] = useState('todas');
  const [histFormatoFiltro, setHistFormatoFiltro] = useState('todos');
  const [histFechaFiltro, setHistFechaFiltro] = useState('');
  const [histPrecioMax, setHistPrecioMax] = useState('');
  const [histPagina, setHistPagina] = useState(1);
  const FILAS_POR_PAGINA = 6;

  // Paginación del catálogo principal y de la tabla del panel de control
  const [paginaCatalogo, setPaginaCatalogo] = useState(1);
  const [paginaAdmin, setPaginaAdmin] = useState(1);
  const LIBROS_POR_PAGINA = 6;

  // Estado para sistema de alertas de precios por correo
  const [modalAlertaLibro, setModalAlertaLibro] = useState(null);
  const [emailAlerta, setEmailAlerta] = useState('');
  const [precioMetaAlerta, setPrecioMetaAlerta] = useState('');
  const [enviandoAlerta, setEnviandoAlerta] = useState(false);
  const [mensajeAlerta, setMensajeAlerta] = useState(null);
  const [alertasRegistradas, setAlertasRegistradas] = useState([]);
  const [filtroCorreoAlerta, setFiltroCorreoAlerta] = useState('');
  const [busquedaLibroAlerta, setBusquedaLibroAlerta] = useState('');

  const [metricas, setMetricas] = useState({
    total_libros: 0,
    total_tiendas: 0,
    tiendas_activas: 0,
    total_registros_precio: 0,
    ultima_extraccion: null,
  });

  const cargarMetricas = async () => {
    try {
      const res = await axios.get(`${API_URL}/admin/dashboard`);
      setMetricas(res.data);
    } catch (error) {
      console.error('Error cargando métricas:', error);
    }
  };

  const cargarTiendas = async () => {
    try {
      const res = await axios.get(`${API_URL}/libros/tiendas`);
      setListaTiendas(res.data || []);
    } catch (error) {
      console.error('Error cargando tiendas:', error);
    }
  };

  const cargarAlertas = async () => {
    try {
      const res = await axios.get(`${API_URL}/alertas/`);
      setAlertasRegistradas(res.data || []);
    } catch (error) {
      console.error('Error cargando alertas:', error);
    }
  };

  const buscarLibros = useCallback(async (termino = '', forzarScraping = false) => {
    setCargandoLibros(true);
    try {
      const res = await axios.get(`${API_URL}/libros/buscar`, {
        params: { q: termino, forzar_scraping: forzarScraping },
      });
      setLibros(res.data.resultados || []);
      setOrigenBusqueda(res.data.origen_busqueda || 'cache_bd');
      setNuevosExtraidos(res.data.nuevos_extraidos || 0);
      if (res.data.origen_busqueda === 'mini_scraping_vivo') {
        cargarMetricas();
      }
    } catch (error) {
      console.error('Error al buscar libros:', error);
      try {
        const resRecientes = await axios.get(`${API_URL}/admin/libros-recientes`);
        setLibros(resRecientes.data || []);
      } catch (err) {
        console.error('Error fallback:', err);
      }
    } finally {
      setCargandoLibros(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const qInicial = params.get('q') || '';
    const histId = params.get('historial');
    cargarMetricas();
    cargarTiendas();
    cargarAlertas();
    buscarLibros(qInicial);
    if (histId) {
      axios
        .get(`${API_URL}/libros/${histId}/historial`)
        .then((res) => setHistorialActivo(res.data))
        .catch(() => {});
    }
  }, [buscarLibros]);

  const handleBuscar = (e) => {
    e.preventDefault();
    setPaginaCatalogo(1);
    buscarLibros(busqueda);
  };

  const handleLimpiarBusqueda = () => {
    setBusqueda('');
    setTiendaFiltro('todas');
    setFormatoFiltro('todos');
    setPrecioMaxFiltro('todos');
    setSoloOfertasFiltro(false);
    setOrdenarPor('relevancia');
    setPaginaCatalogo(1);
    buscarLibros('');
  };

  const handleEjecutarScraping = async () => {
    setCargandoScraping(true);
    setMensajeScraping(null);
    setCambiosDetectados([]);
    try {
      const res = await axios.post(`${API_URL}/admin/scraping/ejecutar`);
      const r = res.data.resultados || {};
      const totalTiendasOk = Object.values(r).filter((v) => v.estado === 'exitoso').length;
      const cambios = res.data.cambios || [];
      const alertasDisp = res.data.alertas_disparadas || [];
      setCambiosDetectados(cambios);
      setMensajeScraping({
        tipo: 'exito',
        texto: `Sincronización completada en ${totalTiendasOk} librerías chilenas (Buscalibre, Antártica, Feria Chilena del Libro, Contrapunto y Ebooks Patagonia).${
          cambios.length > 0
            ? ` Se detectaron ${cambios.length} variación(es) de precio y se dispararon ${alertasDisp.length} alerta(s) por correo.`
            : ' Todos los precios se encuentran sincronizados.'
        }`,
      });
      await cargarMetricas();
      await cargarTiendas();
      await cargarAlertas();
      await buscarLibros(busqueda);
    } catch (error) {
      setMensajeScraping({
        tipo: 'error',
        texto: 'Error de comunicación con el servicio. Verifique que el servidor esté activo.',
      });
    } finally {
      setCargandoScraping(false);
    }
  };

  const handleIniciarEdicion = (libroId, precioObj) => {
    setEditando({
      libroId,
      tiendaId: precioObj.tienda_id,
      tiendaNombre: precioObj.tienda,
      valor: String(Math.round(precioObj.precio)),
      stock: precioObj.stock !== false,
    });
  };

  const handleGuardarPrecio = async (e) => {
    e.preventDefault();
    if (!editando) return;
    const nuevoPrecio = parseFloat(String(editando.valor).replace(/[^\d.]/g, ''));
    if (!nuevoPrecio || nuevoPrecio <= 0) return;

    setGuardandoPrecio(true);
    try {
      await axios.put(`${API_URL}/admin/precios`, {
        libro_id: editando.libroId,
        tienda_id: editando.tiendaId,
        precio: nuevoPrecio,
        stock: editando.stock,
      });
      setMensajeScraping({
        tipo: 'exito',
        texto: `Datos de ${editando.tiendaNombre} actualizados (${formatearPrecio(nuevoPrecio)} · ${editando.stock ? 'Disponible' : 'Sin stock'}). Al presionar "Sincronizar Precios Ahora", el scraper extraerá el estado y precio real de la tienda.`,
      });
      setEditando(null);
      await cargarAlertas();
      await buscarLibros(busqueda);
    } catch (err) {
      setMensajeScraping({
        tipo: 'error',
        texto: 'No fue posible actualizar el precio.',
      });
    } finally {
      setGuardandoPrecio(false);
    }
  };

  const handleVerHistorial = async (libroIdOrObj) => {
    const id = typeof libroIdOrObj === 'object' ? libroIdOrObj.id : libroIdOrObj;
    if (historialActivo && historialActivo.libro_id === id) {
      setHistorialActivo(null);
      return;
    }
    try {
      const res = await axios.get(`${API_URL}/libros/${id}/historial`);
      setHistTiendaFiltro('todas');
      setHistFormatoFiltro('todos');
      setHistFechaFiltro('');
      setHistPrecioMax('');
      setHistPagina(1);
      setHistorialActivo(res.data);
    } catch (err) {
      console.error('Error cargando historial:', err);
    }
  };

  const handleAbrirModalAlerta = (libro) => {
    const preciosValidos = (libro.precios || []).filter((p) => p.precio > 0 && p.stock !== false).map((p) => p.precio);
    const menor = preciosValidos.length > 0 ? Math.min(...preciosValidos) : 10000;
    setModalAlertaLibro(libro);
    setPrecioMetaAlerta(String(Math.max(1000, Math.round(menor * 0.9))));
    setMensajeAlerta(null);
  };

  const handleSuscribirAlerta = async (e) => {
    e.preventDefault();
    if (!modalAlertaLibro || !emailAlerta.trim()) return;
    setEnviandoAlerta(true);
    setMensajeAlerta(null);
    try {
      const payload = {
        libro_id: modalAlertaLibro.id,
        email: emailAlerta.trim(),
        precio_objetivo: precioMetaAlerta ? parseFloat(precioMetaAlerta) : null,
      };
      const res = await axios.post(`${API_URL}/alertas/suscribir`, payload);
      setFiltroCorreoAlerta(emailAlerta.trim());
      setMensajeAlerta({
        tipo: 'exito',
        texto: res.data.mensaje,
      });
      await cargarAlertas();
    } catch (err) {
      setMensajeAlerta({
        tipo: 'error',
        texto: err.response?.data?.detail || 'No fue posible registrar la alerta de precio.',
      });
    } finally {
      setEnviandoAlerta(false);
    }
  };

  const handleEliminarAlerta = async (alertaId) => {
    try {
      await axios.delete(`${API_URL}/alertas/${alertaId}`);
      await cargarAlertas();
    } catch (err) {
      console.error('Error eliminando alerta:', err);
    }
  };

  const formatearPrecio = (precio) => {
    if (precio === null || precio === undefined) return 'No disponible';
    return new Intl.NumberFormat('es-CL', {
      style: 'currency',
      currency: 'CLP',
      maximumFractionDigits: 0,
    }).format(precio);
  };

  const formatearFecha = (fechaStr) => {
    if (!fechaStr) return 'Sin registros';
    const fecha = new Date(fechaStr);
    return fecha.toLocaleString('es-CL');
  };

  const renderVariacion = (p) => {
    if (!p.variacion || p.variacion === 0 || !p.precio_anterior) return null;
    const bajo = p.variacion < 0;
    const monto = formatearPrecio(Math.abs(p.variacion));
    const antes = formatearPrecio(p.precio_anterior);
    return (
      <span className={`price-delta ${bajo ? 'delta-down' : 'delta-up'}`}>
        {bajo ? `Bajó ${monto}` : `Subió ${monto}`} (antes {antes})
      </span>
    );
  };

  // Aplicación de filtros multi-criterio (ComboBox de Tienda, Formato Físico/Digital, Precio máx y Ordenamiento)
  const librosFiltrados = libros
    .map((libro) => {
      let precios = (libro.precios || []).slice();
      if (tiendaFiltro !== 'todas') {
        precios = precios.filter((p) => p.tienda.toLowerCase() === tiendaFiltro.toLowerCase());
      }
      if (formatoFiltro !== 'todos') {
        precios = precios.filter((p) => (p.formato || 'fisico').toLowerCase() === formatoFiltro.toLowerCase());
      }
      return { ...libro, preciosFiltrados: precios };
    })
    .filter((libro) => {
      const precios = libro.preciosFiltrados || [];
      if (precios.length === 0) return false;
      if (precioMaxFiltro !== 'todos') {
        const maxVal = parseFloat(precioMaxFiltro);
        const preciosValidos = precios.map((p) => p.precio).filter((v) => v > 0);
        const menor = preciosValidos.length > 0 ? Math.min(...preciosValidos) : Infinity;
        if (menor > maxVal) return false;
      }
      if (soloOfertasFiltro) {
        const tieneBaja = precios.some((p) => p.variacion && p.variacion < 0);
        if (!tieneBaja) return false;
      }
      return true;
    })
    .slice()
    .sort((a, b) => {
      const pA = a.preciosFiltrados || [];
      const pB = b.preciosFiltrados || [];
      const minA = Math.min(...pA.map((p) => p.precio), Infinity);
      const minB = Math.min(...pB.map((p) => p.precio), Infinity);
      const maxA = Math.max(...pA.map((p) => p.precio), 0);
      const maxB = Math.max(...pB.map((p) => p.precio), 0);
      const ahorroA = maxA - minA;
      const ahorroB = maxB - minB;
      const bajaA = Math.min(...pA.map((p) => p.variacion || 0), 0);
      const bajaB = Math.min(...pB.map((p) => p.variacion || 0), 0);

      if (ordenarPor === 'relevancia' || ordenarPor === 'ia') return (b.score_ia || 0) - (a.score_ia || 0);
      if (ordenarPor === 'mejor_precio') return minA - minB;
      if (ordenarPor === 'mayor_ahorro') return ahorroB - ahorroA;
      if (ordenarPor === 'mayor_baja') return bajaA - bajaB;
      if (ordenarPor === 'titulo_asc') return (a.titulo || '').localeCompare(b.titulo || '');
      return 0;
    });

  // Paginación del Catálogo Principal (6 libros por página)
  const totalPaginasCatalogo = Math.max(1, Math.ceil(librosFiltrados.length / LIBROS_POR_PAGINA));
  const paginaCatalogoSegura = Math.min(paginaCatalogo, totalPaginasCatalogo);
  const librosCatalogoPaginados = librosFiltrados.slice(
    (paginaCatalogoSegura - 1) * LIBROS_POR_PAGINA,
    paginaCatalogoSegura * LIBROS_POR_PAGINA
  );

  // Paginación de la tabla de administración (6 libros por página)
  const totalPaginasAdmin = Math.max(1, Math.ceil(libros.length / LIBROS_POR_PAGINA));
  const paginaAdminSegura = Math.min(paginaAdmin, totalPaginasAdmin);
  const librosAdminPaginados = libros.slice(
    (paginaAdminSegura - 1) * LIBROS_POR_PAGINA,
    paginaAdminSegura * LIBROS_POR_PAGINA
  );

  // Filtrado y paginación del registro cronológico de extracciones (Refinamiento #3 del Profesor)
  const registrosHistorialFiltrados = (historialActivo?.registros || []).filter((reg) => {
    if (histTiendaFiltro !== 'todas' && reg.tienda.toLowerCase() !== histTiendaFiltro.toLowerCase()) {
      return false;
    }
    if (histFormatoFiltro !== 'todos' && (reg.formato || 'fisico').toLowerCase() !== histFormatoFiltro.toLowerCase()) {
      return false;
    }
    if (histPrecioMax && !isNaN(parseFloat(histPrecioMax)) && reg.precio > parseFloat(histPrecioMax)) {
      return false;
    }
    if (histFechaFiltro.trim()) {
      const fTexto = formatearFecha(reg.fecha).toLowerCase();
      const isoTexto = (reg.fecha || '').toLowerCase();
      const qFecha = histFechaFiltro.trim().toLowerCase();
      if (!fTexto.includes(qFecha) && !isoTexto.includes(qFecha)) {
        return false;
      }
    }
    return true;
  });

  const totalPaginasHist = Math.max(1, Math.ceil(registrosHistorialFiltrados.length / FILAS_POR_PAGINA));
  const paginaSegura = Math.min(histPagina, totalPaginasHist);
  const registrosPaginados = registrosHistorialFiltrados.slice(
    (paginaSegura - 1) * FILAS_POR_PAGINA,
    paginaSegura * FILAS_POR_PAGINA
  );

  const opcionesTiendas = listaTiendas.length > 0
    ? listaTiendas.map((t) => t.nombre)
    : ['Buscalibre', 'Antartica', 'Feria Chilena del Libro', 'Contrapunto', 'Green Libros'];

  return (
    <div className="app-layout">
      {/* Header Principal */}
      <header className="main-header">
        <div className="header-content">
          <div className="brand">
            <div className="brand-icon-box">
              <IconBook />
            </div>
            <div>
              <h1>Solobooks</h1>
              <span className="brand-badge">Comparador Inteligente · 5 Librerías</span>
            </div>
          </div>

          <nav className="nav-tabs">
            <button
              className={`nav-tab-btn ${vistaActiva === 'catalogo' ? 'active' : ''}`}
              onClick={() => setVistaActiva('catalogo')}
            >
              Catálogo y Comparador
            </button>
            <button
              className={`nav-tab-btn ${vistaActiva === 'alertas' ? 'active' : ''}`}
              onClick={() => setVistaActiva('alertas')}
            >
              Alertas de Precio
            </button>
          </nav>

          <div className="header-status" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <span><span className="status-indicator"></span> 5 Librerías en Línea</span>
            <button
              type="button"
              onClick={() => setVistaActiva(vistaActiva === 'admin' ? 'catalogo' : 'admin')}
              style={{
                background: vistaActiva === 'admin' ? '#2563eb' : 'rgba(30, 41, 59, 0.7)',
                color: vistaActiva === 'admin' ? '#ffffff' : '#94a3b8',
                border: '1px solid #334155',
                borderRadius: '6px',
                padding: '0.32rem 0.65rem',
                fontSize: '0.76rem',
                cursor: 'pointer',
              }}
              title="Acceso de administrador para gestión y sincronización"
            >
              {vistaActiva === 'admin' ? 'Salir de Admin' : 'Administración'}
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {vistaActiva === 'catalogo' ? (
          <section className="catalog-view">
            <div className="hero-search-section">
              <h2>Encuentra el mejor precio en libros físicos y digitales en Chile</h2>
              <p>Compara ofertas en tiempo real entre librerías nacionales. Si buscas un título que aún no está en el catálogo, Solobooks lo extrae en vivo desde las tiendas y lo guarda automáticamente.</p>

              <form className="search-bar-box" onSubmit={handleBuscar}>
                <span className="search-icon"><IconSearch /></span>
                <input
                  type="text"
                  placeholder="Buscar por título, autor, editorial o ISBN (ej. Harry Potter, Dune, Sapiens, 1984)..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                />
                {busqueda && (
                  <button type="button" className="btn-clear" onClick={handleLimpiarBusqueda}>
                    ✕
                  </button>
                )}
                <button type="submit" className="btn-search">
                  Buscar Libro
                </button>
              </form>

              <div className="filter-chips">
                <span className="filter-label">Librería:</span>
                <select
                  className="filter-select"
                  value={tiendaFiltro}
                  onChange={(e) => {
                    setTiendaFiltro(e.target.value);
                    setPaginaCatalogo(1);
                  }}
                  aria-label="Seleccionar librería"
                >
                  <option value="todas">Todas las librerías ({opcionesTiendas.length})</option>
                  {opcionesTiendas.map((nombreT) => (
                    <option key={nombreT} value={nombreT.toLowerCase()}>
                      {nombreT}
                    </option>
                  ))}
                </select>

                <span className="filter-label">Formato:</span>
                <select
                  className="filter-select"
                  value={formatoFiltro}
                  onChange={(e) => {
                    setFormatoFiltro(e.target.value);
                    setPaginaCatalogo(1);
                  }}
                  aria-label="Seleccionar formato"
                >
                  <option value="todos">Todos (Físico y Digital)</option>
                  <option value="fisico">Solo Físico (Papel)</option>
                  <option value="digital">Solo Digital (ePub / PDF)</option>
                </select>

                <span className="filter-label">Precio máx:</span>
                <select
                  className="filter-select"
                  value={precioMaxFiltro}
                  onChange={(e) => {
                    setPrecioMaxFiltro(e.target.value);
                    setPaginaCatalogo(1);
                  }}
                >
                  <option value="todos">Sin límite</option>
                  <option value="10000">Hasta $10.000</option>
                  <option value="15000">Hasta $15.000</option>
                  <option value="20000">Hasta $20.000</option>
                </select>

                <span className="filter-label">Ordenar:</span>
                <select
                  className="filter-select"
                  value={ordenarPor}
                  onChange={(e) => {
                    setOrdenarPor(e.target.value);
                    setPaginaCatalogo(1);
                  }}
                >
                  <option value="relevancia">Recomendados IA</option>
                  <option value="mejor_precio">Menor precio</option>
                  <option value="mayor_ahorro">Mayor ahorro entre tiendas</option>
                  <option value="mayor_baja">Mayor baja histórica</option>
                  <option value="titulo_asc">Título (A - Z)</option>
                </select>

                <button
                  type="button"
                  className={`chip ${soloOfertasFiltro ? 'active' : ''}`}
                  onClick={() => {
                    setSoloOfertasFiltro(!soloOfertasFiltro);
                    setPaginaCatalogo(1);
                  }}
                >
                  Solo con baja de precio
                </button>
              </div>
            </div>

            <div className="results-header">
              <h3>
                {cargandoLibros
                  ? 'Buscando en catálogo y librerías...'
                  : `Libros disponibles (${librosFiltrados.length}) · Página ${paginaCatalogoSegura} de ${totalPaginasCatalogo}`}
              </h3>
              <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <span className="query-tag">
                  {origenBusqueda === 'mini_scraping_vivo'
                    ? `Extracción en vivo: ${nuevosExtraidos} nuevo(s) libro(s) incorporado(s) al catálogo`
                    : 'Catálogo sincronizado · Ordenado por conveniencia IA'}
                </span>
                {busqueda && (
                  <button
                    type="button"
                    className="btn-edit-price"
                    onClick={() => buscarLibros(busqueda, true)}
                    disabled={cargandoLibros}
                  >
                    <IconSync /> Buscar más ediciones en vivo
                  </button>
                )}
              </div>
            </div>

            {cargandoLibros ? (
              <div className="loading-state">
                <div className="spinner"></div>
                <p>Cargando información...</p>
              </div>
            ) : librosFiltrados.length === 0 ? (
              <div className="empty-catalog">
                <p>No se encontraron libros para los filtros seleccionados.</p>
                <button className="btn-secondary" onClick={handleLimpiarBusqueda}>
                  Restablecer filtros
                </button>
              </div>
            ) : (
              <>
                <div className="books-grid">
                  {librosCatalogoPaginados.map((libro) => {
                  const listaPrecios = libro.preciosFiltrados || libro.precios || [];
                  const preciosValidos = listaPrecios
                    .filter((p) => p.precio && p.precio > 0 && p.stock !== false)
                    .map((p) => p.precio);
                  const menorPrecio = preciosValidos.length > 0 ? Math.min(...preciosValidos) : null;
                  const mayorPrecio = preciosValidos.length > 1 ? Math.max(...preciosValidos) : null;
                  const ahorro = menorPrecio && mayorPrecio ? mayorPrecio - menorPrecio : 0;
                  const tiendaMasBarata = listaPrecios.find((p) => p.precio === menorPrecio && p.stock !== false)?.tienda;
                  const portadaSrc = libro.imagen_url || (libro.isbn ? `/covers/${libro.isbn}.jpg` : null);

                  return (
                    <article key={libro.id} className="book-card">
                      <div className="book-cover-placeholder">
                        {portadaSrc ? (
                          <img
                            src={portadaSrc}
                            alt={`Portada de ${libro.titulo}`}
                            className="book-cover-img"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        ) : (
                          <IconBook />
                        )}
                        {ahorro > 0 && (
                          <span className="savings-ribbon">
                            Ahorra {formatearPrecio(ahorro)} en {tiendaMasBarata}
                          </span>
                        )}
                        {libro.score_ia > 0 && (
                          <span className="ia-match-badge">
                            Índice IA: {libro.score_ia} pts
                          </span>
                        )}
                      </div>
                      <div className="book-card-body">
                        <h4 className="book-title">{libro.titulo}</h4>
                        <p className="book-author">Autor: {libro.autor || 'No especificado'}</p>

                        <div className="book-meta">
                          <span><strong>Editorial:</strong> {libro.editorial || 'No informada'}</span>
                          {libro.isbn && <span><strong>ISBN-13:</strong> {libro.isbn}</span>}
                        </div>

                        <div className="prices-comparison-box">
                          <span className="comparison-title">Precios comparados ({listaPrecios.length} tiendas):</span>
                          {listaPrecios.length > 0 ? (
                            listaPrecios.map((p, idx) => {
                              const disponible = p.stock !== false;
                              const esElMejor = disponible && menorPrecio && p.precio === menorPrecio;
                              const claseTienda = obtenerClaseTienda(p.tienda);
                              const esDigital = (p.formato || 'fisico').toLowerCase() === 'digital';
                              return (
                                <div
                                  key={idx}
                                  className={`store-price-row ${claseTienda} ${esElMejor ? 'best-price' : ''}`}
                                  style={!disponible ? { opacity: 0.65 } : undefined}
                                >
                                  <div className="store-price-top">
                                    <div className="store-name-group">
                                      <span className="store-name">{p.tienda}</span>
                                      <span className={`format-pill ${esDigital ? 'digital' : 'fisico'}`}>
                                        {esDigital ? 'eBook' : 'Físico'}
                                      </span>
                                      {esElMejor && <span className="best-tag">Mejor precio</span>}
                                    </div>
                                    <span className="store-price-value">
                                      {disponible ? (
                                        formatearPrecio(p.precio)
                                      ) : (
                                        <span className="price-delta delta-up">Sin stock</span>
                                      )}
                                    </span>
                                  </div>
                                  <div className="store-price-bottom">
                                    <div className="store-variation-slot">
                                      {disponible ? (
                                        renderVariacion(p) || <span className="stock-status-tag">En stock</span>
                                      ) : (
                                        <span className="stock-status-tag out">No disponible</span>
                                      )}
                                    </div>
                                    {p.url && (
                                      <a
                                        href={p.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="store-external-link"
                                        title={`Abrir página directa de ${p.tienda}`}
                                      >
                                        Ir a tienda ↗
                                      </a>
                                    )}
                                  </div>
                                </div>
                              );
                            })
                          ) : (
                            <p className="no-prices">Sin precios registrados</p>
                          )}

                          <div className="card-actions-row">
                            <button
                              type="button"
                              className="btn-card-history"
                              onClick={() => handleVerHistorial(libro)}
                            >
                              <IconChart /> Evolución e historial
                            </button>
                            <button
                              type="button"
                              className="btn-card-alert"
                              onClick={() => handleAbrirModalAlerta(libro)}
                              title="Recibir alerta por correo cuando baje de precio"
                            >
                              <IconBell /> Alerta de precio
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
                </div>

                {/* Barra de Paginación del Catálogo Principal */}
                <div className="pagination-bar" style={{ marginTop: '1.75rem' }}>
                  <span className="pagination-info">
                    Mostrando libros <strong>{(paginaCatalogoSegura - 1) * LIBROS_POR_PAGINA + 1}</strong> a{' '}
                    <strong>{Math.min(paginaCatalogoSegura * LIBROS_POR_PAGINA, librosFiltrados.length)}</strong> de{' '}
                    <strong>{librosFiltrados.length}</strong> (Página <strong>{paginaCatalogoSegura}</strong> de <strong>{totalPaginasCatalogo}</strong>)
                  </span>
                  <div className="pagination-buttons">
                    <button
                      type="button"
                      className="btn-page"
                      disabled={paginaCatalogoSegura <= 1}
                      onClick={() => setPaginaCatalogo((p) => Math.max(1, p - 1))}
                    >
                      ← Anterior
                    </button>
                    {Array.from({ length: totalPaginasCatalogo }).map((_, idx) => {
                      const numPag = idx + 1;
                      return (
                        <button
                          key={numPag}
                          type="button"
                          className={`btn-page ${paginaCatalogoSegura === numPag ? 'active-page' : ''}`}
                          style={
                            paginaCatalogoSegura === numPag
                              ? { background: '#2563eb', color: '#ffffff', borderColor: '#2563eb' }
                              : undefined
                          }
                          onClick={() => setPaginaCatalogo(numPag)}
                        >
                          {numPag}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      className="btn-page"
                      disabled={paginaCatalogoSegura >= totalPaginasCatalogo}
                      onClick={() => setPaginaCatalogo((p) => Math.min(totalPaginasCatalogo, p + 1))}
                    >
                      Siguiente →
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
        ) : vistaActiva === 'alertas' ? (
          /* ========================================================== */
          /* VISTA 2: ALERTAS DE PRECIO PARA LECTORES                   */
          /* ========================================================== */
          <section className="admin-view">
            <div className="hero-search-section" style={{ marginBottom: '1.5rem' }}>
              <h2>Alertas de Baja de Precio por Correo Electrónico</h2>
              <p>
                Busca el libro que te interesa, define cuánto quieres pagar en CLP y recibe un correo automático apenas alguna de las 5 librerías chilenas baje a ese precio.
              </p>

              {/* Buscador de libros para configurar una alerta (reemplaza la lista desplegable) */}
              <div className="search-bar" style={{ marginTop: '1.1rem' }}>
                <div className="search-input-wrapper">
                  <IconSearch />
                  <input
                    type="text"
                    placeholder="Busca un libro por título, autor o ISBN para crear una alerta (ej: Hábitos Atómicos, 1984, Cien años)..."
                    value={busquedaLibroAlerta}
                    onChange={(e) => setBusquedaLibroAlerta(e.target.value)}
                  />
                </div>
                {busquedaLibroAlerta && (
                  <button
                    type="button"
                    className="btn-clear"
                    onClick={() => setBusquedaLibroAlerta('')}
                  >
                    Limpiar
                  </button>
                )}
              </div>
            </div>

            {/* Grilla visual de libros encontrados para activar alerta con un clic */}
            <div className="db-table-card" style={{ marginBottom: '1.75rem' }}>
              <div className="db-table-header">
                <div>
                  <h3>1. Selecciona el libro que deseas monitorear</h3>
                  <p className="db-table-hint">
                    {busquedaLibroAlerta.trim()
                      ? `Resultados para "${busquedaLibroAlerta}": haz clic en "Configurar Alerta" en el libro que buscas.`
                      : 'Mostrando libros destacados del catálogo. Usa el buscador de arriba para encontrar cualquier título.'}
                  </p>
                </div>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
                  gap: '1rem',
                  padding: '0.5rem 0',
                }}
              >
                {libros
                  .filter((lib) => {
                    const q = busquedaLibroAlerta.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      (lib.titulo || '').toLowerCase().includes(q) ||
                      (lib.autor || '').toLowerCase().includes(q) ||
                      (lib.isbn || '').toLowerCase().includes(q)
                    );
                  })
                  .slice(0, 6)
                  .map((lib) => (
                    <div
                      key={lib.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.9rem',
                        background: 'rgba(15, 23, 42, 0.65)',
                        border: '1px solid #1e293b',
                        borderRadius: '10px',
                        padding: '0.85rem',
                      }}
                    >
                      {lib.imagen_url && (
                        <img
                          src={lib.imagen_url}
                          alt={lib.titulo}
                          style={{
                            width: '54px',
                            height: '78px',
                            objectFit: 'cover',
                            borderRadius: '6px',
                            flexShrink: 0,
                          }}
                        />
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 700, color: '#f8fafc', fontSize: '0.93rem', marginBottom: '0.18rem' }}>
                          {lib.titulo}
                        </div>
                        <div style={{ color: '#94a3b8', fontSize: '0.8rem', marginBottom: '0.35rem' }}>
                          {lib.autor}
                        </div>
                        <div style={{ color: '#38bdf8', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.55rem' }}>
                          Mejor precio hoy: {formatearPrecio(lib.mejor_precio)} ({lib.tienda_mejor_precio})
                        </div>
                        <button
                          type="button"
                          className="btn-card-alert"
                          style={{ width: '100%', justifyContent: 'center', padding: '0.42rem 0.65rem' }}
                          onClick={() => handleAbrirModalAlerta(lib)}
                        >
                          <IconBell /> Configurar Alerta
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            {/* Consulta de alertas activas ingresando el correo del lector (privado por correo) */}
            <div className="db-table-card" style={{ marginBottom: '1.5rem' }}>
              <div className="db-table-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <h3>2. Consultar o cancelar mis alertas activas</h3>
                  <p className="db-table-hint">
                    Ingresa tu correo electrónico para ver únicamente las alertas que tú has registrado.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <input
                    type="email"
                    className="filter-select"
                    placeholder="Escribe tu correo (ej: lector@correo.cl)..."
                    value={filtroCorreoAlerta}
                    onChange={(e) => setFiltroCorreoAlerta(e.target.value)}
                    style={{ minWidth: '280px', padding: '0.5rem 0.85rem' }}
                  />
                </div>
              </div>

              {!filtroCorreoAlerta.trim() ? (
                <div style={{ textAlign: 'center', color: '#94a3b8', padding: '1.75rem 1rem' }}>
                  Escribe tu correo electrónico en el recuadro de la derecha para consultar el estado de tus alertas registradas (o configura una nueva alerta arriba).
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="custom-table compact">
                    <thead>
                      <tr>
                        <th>N°</th>
                        <th>Libro Monitoreado</th>
                        <th>Correo del Lector</th>
                        <th>Meta de Precio</th>
                        <th>Estado / Notificación</th>
                        <th>Acción</th>
                      </tr>
                    </thead>
                    <tbody>
                      {alertasRegistradas.filter((al) =>
                        (al.email || '').toLowerCase().includes(filtroCorreoAlerta.trim().toLowerCase())
                      ).length === 0 ? (
                        <tr>
                          <td colSpan="6" style={{ textAlign: 'center', color: '#94a3b8', padding: '1.5rem' }}>
                            No se encontraron alertas registradas para <strong>{filtroCorreoAlerta}</strong>.
                          </td>
                        </tr>
                      ) : (
                        alertasRegistradas
                          .filter((al) =>
                            (al.email || '').toLowerCase().includes(filtroCorreoAlerta.trim().toLowerCase())
                          )
                          .map((al, idx) => (
                            <tr key={al.id}>
                              <td>#{idx + 1}</td>
                              <td><strong>{al.titulo}</strong></td>
                              <td>{al.email}</td>
                              <td>{al.precio_objetivo ? formatearPrecio(al.precio_objetivo) : 'Cualquier baja'}</td>
                              <td>
                                <span className={`price-delta ${al.notificada ? 'delta-down' : ''}`}>
                                  {al.notificada ? 'Notificada por Email' : 'Monitoreando'}
                                </span>
                                {al.ultimo_mensaje && (
                                  <span className="subtext" style={{ marginTop: '0.2rem' }}>{al.ultimo_mensaje}</span>
                                )}
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="btn-inline-cancel"
                                  onClick={() => handleEliminarAlerta(al.id)}
                                >
                                  Cancelar alerta
                                </button>
                              </td>
                            </tr>
                          ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        ) : (
          /* ========================================================== */
          /* VISTA 3: PANEL DE ADMINISTRACIÓN                           */
          /* ========================================================== */
          <section className="admin-view">
            <div className="metrics-grid">
              <div className="metric-card">
                <div className="metric-icon"><IconBook /></div>
                <div className="metric-info">
                  <span className="metric-label">Total de Libros</span>
                  <strong className="metric-value">{metricas.total_libros}</strong>
                </div>
              </div>

              <div className="metric-card">
                <div className="metric-icon"><IconStore /></div>
                <div className="metric-info">
                  <span className="metric-label">Tiendas Monitoreadas</span>
                  <strong className="metric-value">{metricas.tiendas_activas} de {metricas.total_tiendas}</strong>
                </div>
              </div>

              <div className="metric-card">
                <div className="metric-icon"><IconTag /></div>
                <div className="metric-info">
                  <span className="metric-label">Precios Registrados</span>
                  <strong className="metric-value">{metricas.total_registros_precio}</strong>
                </div>
              </div>

              <div className="metric-card">
                <div className="metric-icon"><IconClock /></div>
                <div className="metric-info">
                  <span className="metric-label">Última Actualización</span>
                  <span className="metric-date">{formatearFecha(metricas.ultima_extraccion)}</span>
                </div>
              </div>
            </div>

            <div className="action-card">
              <div className="action-card-text">
                <h3>Sincronización Multi-Tienda (5 Librerías Chilenas)</h3>
                <p>
                  Ejecuta el orquestador de web scraping sobre <strong>Buscalibre</strong>, <strong>Antártica</strong>, <strong>Feria Chilena del Libro</strong>, <strong>Contrapunto</strong> y <strong>Green Libros</strong> y evalúa las alertas activas.
                </p>
              </div>
              <button
                className={`btn-action ${cargandoScraping ? 'btn-loading' : ''}`}
                onClick={handleEjecutarScraping}
                disabled={cargandoScraping}
              >
                <IconSync />
                {cargandoScraping ? 'Sincronizando 5 tiendas...' : 'Sincronizar Precios Ahora'}
              </button>
            </div>

            {mensajeScraping && (
              <div className={`alert-card ${mensajeScraping.tipo}`}>
                {mensajeScraping.texto}
              </div>
            )}

            {cambiosDetectados.length > 0 && (
              <div className="changes-card">
                <h4>Cambios de precio detectados en la última sincronización ({cambiosDetectados.length})</h4>
                <div className="changes-table-wrapper">
                  <table className="custom-table compact">
                    <thead>
                      <tr>
                        <th>Libro</th>
                        <th>Tienda</th>
                        <th>Precio Anterior</th>
                        <th>Precio Nuevo (Extraído)</th>
                        <th>Variación</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cambiosDetectados.map((c, i) => {
                        const bajo = c.diferencia < 0;
                        return (
                          <tr key={i}>
                            <td><strong>{c.libro}</strong></td>
                            <td>{c.tienda}</td>
                            <td className="price-old">{formatearPrecio(c.precio_anterior)}</td>
                            <td><strong>{formatearPrecio(c.precio_nuevo)}</strong></td>
                            <td>
                              <span className={`price-delta ${bajo ? 'delta-down' : 'delta-up'}`}>
                                {bajo ? `Bajó ${formatearPrecio(Math.abs(c.diferencia))}` : `Subió ${formatearPrecio(c.diferencia)}`}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Tabla de Base de Datos con Gestión de Precios */}
            <div className="db-table-card">
              <div className="db-table-header">
                <div>
                  <h3>Gestión de Catálogo y Precios Homologados (ISBN-13)</h3>
                  <p className="db-table-hint">
                    Administración del catálogo centralizado y control de precios vigentes por librería.
                  </p>
                </div>
              </div>
              <div className="table-responsive">
                <table className="custom-table">
                  <thead>
                    <tr>
                      <th>N°</th>
                      <th>Título y Autor</th>
                      <th>Editorial / ISBN</th>
                      <th>Precios por Tienda (5 Librerías)</th>
                      <th>Historial</th>
                    </tr>
                  </thead>
                  <tbody>
                    {librosAdminPaginados.map((libro, index) => (
                      <tr key={libro.id}>
                        <td><span className="row-number">{(paginaAdminSegura - 1) * LIBROS_POR_PAGINA + index + 1}</span></td>
                        <td>
                          <strong>{libro.titulo}</strong>
                          <span className="subtext">{libro.autor || 'Autor no especificado'}</span>
                        </td>
                        <td>
                          <div>{libro.editorial || 'Sin editorial'}</div>
                          <span className="isbn-code">ISBN: {libro.isbn || 'S/N'}</span>
                        </td>
                        <td>
                          <div className="badges-list">
                            {libro.precios && libro.precios.map((p, idx) => {
                              const enEdicion =
                                editando &&
                                editando.libroId === libro.id &&
                                editando.tiendaId === p.tienda_id;

                              return (
                                <div key={idx} className="price-edit-group">
                                  {enEdicion ? (
                                    <form className="inline-edit-form" onSubmit={handleGuardarPrecio}>
                                      <span className="inline-store-label">{p.tienda}: $</span>
                                      <input
                                        type="number"
                                        min="100"
                                        step="10"
                                        className="inline-price-input"
                                        value={editando.valor}
                                        onChange={(e) => setEditando({ ...editando, valor: e.target.value })}
                                        autoFocus
                                      />
                                      <select
                                        className="inline-price-input"
                                        style={{ width: '115px' }}
                                        value={editando.stock ? 'true' : 'false'}
                                        onChange={(e) => setEditando({ ...editando, stock: e.target.value === 'true' })}
                                      >
                                        <option value="true">Disponible</option>
                                        <option value="false">Sin stock</option>
                                      </select>
                                      <button type="submit" className="btn-inline-save" disabled={guardandoPrecio}>
                                        Guardar
                                      </button>
                                      <button
                                        type="button"
                                        className="btn-inline-cancel"
                                        onClick={() => setEditando(null)}
                                      >
                                        Cancelar
                                      </button>
                                    </form>
                                  ) : (
                                    <>
                                      <span className={`badge ${obtenerClaseTienda(p.tienda)}`}>
                                        {p.tienda}: {p.stock === false ? 'Sin stock' : formatearPrecio(p.precio)}
                                      </span>
                                      {renderVariacion(p)}
                                      <button
                                        type="button"
                                        className="btn-edit-price"
                                        title={`Editar precio de ${p.tienda}`}
                                        onClick={() => handleIniciarEdicion(libro.id, p)}
                                      >
                                        <IconEdit /> Editar
                                      </button>
                                    </>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-history"
                            onClick={() => handleVerHistorial(libro)}
                          >
                            <IconChart /> Ver historial
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Paginación de la Tabla del Panel de Control */}
              <div className="pagination-bar">
                <span className="pagination-info">
                  Mostrando página <strong>{paginaAdminSegura}</strong> de <strong>{totalPaginasAdmin}</strong> ({libros.length} libros en catálogo)
                </span>
                <div className="pagination-buttons">
                  <button
                    type="button"
                    className="btn-page"
                    disabled={paginaAdminSegura <= 1}
                    onClick={() => setPaginaAdmin((p) => Math.max(1, p - 1))}
                  >
                    ← Anterior
                  </button>
                  {Array.from({ length: totalPaginasAdmin }).map((_, idx) => {
                    const numPag = idx + 1;
                    return (
                      <button
                        key={numPag}
                        type="button"
                        className="btn-page"
                        style={
                          paginaAdminSegura === numPag
                            ? { background: '#2563eb', color: '#ffffff', borderColor: '#2563eb' }
                            : undefined
                        }
                        onClick={() => setPaginaAdmin(numPag)}
                      >
                        {numPag}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    className="btn-page"
                    disabled={paginaAdminSegura >= totalPaginasAdmin}
                    onClick={() => setPaginaAdmin((p) => Math.min(totalPaginasAdmin, p + 1))}
                  >
                    Siguiente →
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Modal Interactivo de Evolución Histórica + Filtros + Paginación + Recomendaciones IA */}
        {historialActivo && (
          <div className="modal-overlay" onClick={() => setHistorialActivo(null)}>
            <div className="modal-history-card" onClick={(e) => e.stopPropagation()}>
              <div className="modal-history-header">
                <div>
                  <span className="modal-tag">Evolución Histórica de Precios</span>
                  <h3>{historialActivo.titulo}</h3>
                  <p className="modal-sub">
                    Autor: {historialActivo.autor} · Editorial: {historialActivo.editorial}
                    {historialActivo.isbn ? ` · ISBN: ${historialActivo.isbn}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-close-modal"
                  onClick={() => setHistorialActivo(null)}
                >
                  Cerrar ✕
                </button>
              </div>

              {historialActivo.resumen && (
                <div className="history-kpis">
                  <div className="history-kpi-box best">
                    <span>Mejor Precio Actual</span>
                    <strong>{formatearPrecio(historialActivo.resumen.mejor_precio_actual)}</strong>
                    <small>{historialActivo.resumen.tienda_mas_economica}</small>
                  </div>
                  <div className="history-kpi-box">
                    <span>Mínimo Histórico</span>
                    <strong>{formatearPrecio(historialActivo.resumen.precio_minimo_historico)}</strong>
                    <small>Precio más bajo registrado</small>
                  </div>
                  <div className="history-kpi-box">
                    <span>Máximo Registrado</span>
                    <strong>{formatearPrecio(historialActivo.resumen.precio_maximo_historico)}</strong>
                    <small>Precio de lista mayor</small>
                  </div>
                  <div className="history-kpi-box">
                    <span>Capturas en BD</span>
                    <strong>{historialActivo.resumen.total_capturas} lecturas</strong>
                    <small>Historial en PostgreSQL</small>
                  </div>
                </div>
              )}

              {historialActivo.series_por_tienda && (
                <GraficoEvolucionPrecios
                  seriesPorTienda={historialActivo.series_por_tienda}
                  formatearPrecio={formatearPrecio}
                />
              )}

              {historialActivo.similares_ia && historialActivo.similares_ia.length > 0 && (
                <div className="ia-recommendations-box">
                  <div className="ia-rec-header">
                    <span className="modal-tag">Sugerencias Inteligentes</span>
                    <h4>Libros similares recomendados del catálogo</h4>
                  </div>
                  <div className="ia-rec-grid">
                    {historialActivo.similares_ia.map((sim) => (
                      <div
                        key={sim.id}
                        className="ia-rec-card"
                        onClick={() => handleVerHistorial(sim.id)}
                        title="Ver historial de este libro recomendado"
                      >
                        <div className="ia-rec-info">
                          <strong>{sim.titulo}</strong>
                          <span>{sim.autor} · {sim.editorial}</span>
                        </div>
                        <span className="ia-sim-pill">Afinidad {sim.similitud_ia}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tabla cronológica de capturas con Filtros y Paginación (Refinamiento #3 del Profesor) */}
              <div className="modal-table-section">
                <div className="history-table-header-row">
                  <h4>Registro cronológico de extracciones ({registrosHistorialFiltrados.length} registros)</h4>
                  <div className="history-filters-bar">
                    <select
                      className="history-filter-input"
                      value={histTiendaFiltro}
                      onChange={(e) => {
                        setHistTiendaFiltro(e.target.value);
                        setHistPagina(1);
                      }}
                    >
                      <option value="todas">Tienda: Todas</option>
                      {opcionesTiendas.map((t) => (
                        <option key={t} value={t.toLowerCase()}>{t}</option>
                      ))}
                    </select>

                    <select
                      className="history-filter-input"
                      value={histFormatoFiltro}
                      onChange={(e) => {
                        setHistFormatoFiltro(e.target.value);
                        setHistPagina(1);
                      }}
                    >
                      <option value="todos">Formato: Todos</option>
                      <option value="fisico">Físico</option>
                      <option value="digital">Digital</option>
                    </select>

                    <input
                      type="number"
                      className="history-filter-input"
                      placeholder="Precio máx CLP..."
                      value={histPrecioMax}
                      onChange={(e) => {
                        setHistPrecioMax(e.target.value);
                        setHistPagina(1);
                      }}
                    />

                    <input
                      type="text"
                      className="history-filter-input"
                      placeholder="Filtrar fecha/hora..."
                      value={histFechaFiltro}
                      onChange={(e) => {
                        setHistFechaFiltro(e.target.value);
                        setHistPagina(1);
                      }}
                    />
                  </div>
                </div>

                <table className="custom-table compact">
                  <thead>
                    <tr>
                      <th>ID Captura</th>
                      <th>Tienda</th>
                      <th>Precio CLP</th>
                      <th>Formato</th>
                      <th>Fecha y Hora de Captura</th>
                    </tr>
                  </thead>
                  <tbody>
                    {registrosPaginados.length === 0 ? (
                      <tr>
                        <td colSpan="5" style={{ textAlign: 'center', color: '#94a3b8' }}>
                          No hay capturas que coincidan con los filtros aplicados.
                        </td>
                      </tr>
                    ) : (
                      registrosPaginados.map((reg) => (
                        <tr key={reg.id}>
                          <td>#{reg.id}</td>
                          <td>
                            <span className={`badge ${obtenerClaseTienda(reg.tienda)}`}>{reg.tienda}</span>
                          </td>
                          <td><strong>{formatearPrecio(reg.precio)}</strong></td>
                          <td>{reg.formato === 'fisico' ? 'Físico' : 'Digital (eBook)'}</td>
                          <td>{formatearFecha(reg.fecha)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>

                {/* Controles de Paginación */}
                <div className="pagination-bar">
                  <span className="pagination-info">
                    Mostrando página <strong>{paginaSegura}</strong> de <strong>{totalPaginasHist}</strong> ({registrosHistorialFiltrados.length} capturas totales)
                  </span>
                  <div className="pagination-buttons">
                    <button
                      type="button"
                      className="btn-page"
                      disabled={paginaSegura <= 1}
                      onClick={() => setHistPagina((p) => Math.max(1, p - 1))}
                    >
                      ← Anterior
                    </button>
                    <button
                      type="button"
                      className="btn-page"
                      disabled={paginaSegura >= totalPaginasHist}
                      onClick={() => setHistPagina((p) => Math.min(totalPaginasHist, p + 1))}
                    >
                      Siguiente →
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {modalAlertaLibro && (
          <div className="modal-overlay" onClick={() => setModalAlertaLibro(null)}>
            <div className="modal-history-card modal-alert-box" onClick={(e) => e.stopPropagation()}>
              <div className="modal-history-header">
                <div>
                  <span className="modal-tag">Notificaciones de Ofertas</span>
                  <h3>Crear Alerta de Precio: {modalAlertaLibro.titulo}</h3>
                  <p className="modal-sub">
                    Te enviaremos un correo electrónico apenas detectemos una baja de precio o cuando alcance tu monto objetivo en cualquiera de las 5 librerías.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-close-modal"
                  onClick={() => setModalAlertaLibro(null)}
                >
                  Cerrar ✕
                </button>
              </div>

              <form className="alert-subscribe-form" onSubmit={handleSuscribirAlerta}>
                <div className="form-group">
                  <label>Correo electrónico del lector:</label>
                  <input
                    type="email"
                    required
                    placeholder="ejemplo@uandresbello.edu"
                    value={emailAlerta}
                    onChange={(e) => setEmailAlerta(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Precio objetivo deseado en CLP (opcional):</label>
                  <input
                    type="number"
                    min="1000"
                    step="100"
                    placeholder="Ej: 12000"
                    value={precioMetaAlerta}
                    onChange={(e) => setPrecioMetaAlerta(e.target.value)}
                  />
                </div>
                <div className="alert-form-actions">
                  <button type="submit" className="btn-action" disabled={enviandoAlerta}>
                    <IconBell /> {enviandoAlerta ? 'Activando alerta...' : 'Activar Alerta por Correo'}
                  </button>
                </div>
              </form>

              {mensajeAlerta && (
                <div className={`alert-card ${mensajeAlerta.tipo}`} style={{ marginTop: '1rem', marginBottom: 0 }}>
                  {mensajeAlerta.texto}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      <footer className="main-footer">
        <p>© 2026 Solobooks Chile — Comparador Inteligente de Precios y Disponibilidad de Libros en 5 Librerías Nacionales.</p>
      </footer>
    </div>
  );
}

export default App;
