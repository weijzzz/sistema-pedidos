import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, BarChart3, BellRing, History, AlertCircle, Clock, CheckCircle2, HelpCircle, X, Copy, Check, RotateCcw, Trash2, CalendarDays, Table2 } from 'lucide-react';
import { clsx } from 'clsx';
import { db, type LineaPedido, type PedidoGuardado } from '../db/db';
import { changeOrderDay, deleteOrder } from '../db/orders';
import { useStore } from '../store/useStore';
import { sortByOrden } from '../lib/order';
import {
  PERIODOS,
  daysBetween,
  fromDia,
  inPeriod,
  periodStart,
  ranking,
  reparto,
  reposicion,
  resumen,
  tendencia,
  toDia,
  type EstadoReposicion,
  type Granularidad,
  type Medida,
  type Periodo,
} from '../lib/analytics';
import { ColumnChart } from '../components/charts/ColumnChart';
import { INK } from '../components/charts/ink';
import { BarList } from '../components/charts/BarList';
import { useBackButton } from '../utils/useBackButton';

type Tab = 'resumen' | 'reposicion' | 'historial';

interface Props {
  onBack: () => void;
  /** Load a saved order's quantities into the list. */
  onRepeat: (pedido: PedidoGuardado, lineas: LineaPedido[]) => void;
}

const fmt = (v: number) => v.toLocaleString('es-ES', { maximumFractionDigits: 1 });
const diaLargo = (dia: string) => fromDia(dia).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
const diaCorto = (dia: string) => fromDia(dia).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
const hace = (n: number) => (n <= 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`);
const productosTxt = (n: number) => `${n} ${n === 1 ? 'producto' : 'productos'}`;
const cantidadTxt = (l: LineaPedido) => `${l.cantidad}${l.unidad ? ` ${l.unidad}` : ''}`;

export function StatsView({ onBack, onRepeat }: Props) {
  const [tab, setTab] = useState<Tab>('resumen');
  const [periodo, setPeriodo] = useState<Periodo>('3m');
  const [catFiltro, setCatFiltro] = useState('');
  const [pedidoAbierto, setPedidoAbierto] = useState<string | null>(null);
  const [productoAbierto, setProductoAbierto] = useState<string | null>(null);

  const categorias = useStore((s) => s.categorias);
  const productos = useStore((s) => s.productos);
  const sortedCats = useMemo(() => sortByOrden(categorias), [categorias]);

  const lineas = useLiveQuery(() => db.lineas.toArray(), []);
  const pedidos = useLiveQuery(() => db.pedidos.orderBy('fecha').reverse().toArray(), []);

  const closePedido = useCallback(() => setPedidoAbierto(null), []);
  const closeProducto = useCallback(() => setProductoAbierto(null), []);
  useBackButton(pedidoAbierto !== null, closePedido, 'stats-pedido');
  useBackButton(productoAbierto !== null, closeProducto, 'stats-producto');

  const today = toDia(new Date());
  const filtradas = useMemo(
    () => (lineas ?? []).filter((l) => !catFiltro || l.categoriaId === catFiltro),
    [lineas, catFiltro]
  );

  const loading = lineas === undefined || pedidos === undefined;
  const vacio = !loading && pedidos.length === 0;

  return (
    <div className="flex flex-col h-[100dvh] bg-gray-50 max-w-md mx-auto shadow-lg overflow-hidden relative">
      <div className="h-14 bg-white border-b border-gray-200 flex items-center px-4 shrink-0 z-20 box-content" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
        <button type="button" aria-label="Volver" onClick={onBack} className="p-2 -ml-2 mr-2 text-gray-600 hover:text-gray-900 rounded-full hover:bg-gray-100">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-lg font-bold text-gray-800">Análisis</h1>
        {pedidos && pedidos.length > 0 && <span className="ml-auto text-xs text-gray-500">{pedidos.length} pedidos guardados</span>}
      </div>

      <div className="flex bg-white border-b border-gray-200 shrink-0">
        <TabBtn active={tab === 'resumen'} onClick={() => setTab('resumen')} icon={<BarChart3 className="w-4 h-4 mb-1" />} label="Resumen" />
        <TabBtn active={tab === 'reposicion'} onClick={() => setTab('reposicion')} icon={<BellRing className="w-4 h-4 mb-1" />} label="Reposición" />
        <TabBtn active={tab === 'historial'} onClick={() => setTab('historial')} icon={<History className="w-4 h-4 mb-1" />} label="Historial" />
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)' }}>
        {loading ? (
          <p className="p-6 text-center text-sm text-gray-400">Cargando…</p>
        ) : vacio ? (
          <EmptyState />
        ) : (
          <>
            {tab !== 'historial' && (
              <Filtros
                periodo={tab === 'resumen' ? periodo : null}
                setPeriodo={setPeriodo}
                catFiltro={catFiltro}
                setCatFiltro={setCatFiltro}
                categorias={sortedCats}
              />
            )}
            {tab === 'resumen' && <Resumen lineas={filtradas} periodo={periodo} today={today} catFiltro={catFiltro} onProducto={setProductoAbierto} />}
            {tab === 'reposicion' && (
              <Reposicion lineas={filtradas} productos={productos.filter((p) => !catFiltro || p.categoriaId === catFiltro)} today={today} onProducto={setProductoAbierto} />
            )}
            {tab === 'historial' && <Historial pedidos={pedidos} onOpen={setPedidoAbierto} />}
          </>
        )}
      </div>

      {pedidoAbierto && pedidos && lineas && (
        <PedidoSheet
          pedido={pedidos.find((p) => p.id === pedidoAbierto)}
          lineas={lineas.filter((l) => l.pedidoId === pedidoAbierto)}
          onClose={closePedido}
          onRepeat={onRepeat}
        />
      )}
      {productoAbierto && lineas && (
        <ProductoSheet productoId={productoAbierto} lineas={lineas.filter((l) => l.productoId === productoAbierto)} today={today} onClose={closeProducto} />
      )}
    </div>
  );
}

// ── pieces ──────────────────────────────────────────────────────────────────

function TabBtn({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={clsx('flex-1 flex flex-col items-center py-2.5 border-b-2 text-xs font-medium', active ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500')}
    >
      {icon}
      {label}
    </button>
  );
}

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { key: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg bg-gray-100 p-0.5">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          role="radio"
          aria-checked={value === o.key}
          onClick={() => onChange(o.key)}
          className={clsx('px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap', value === o.key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Card({ title, right, children, note }: { title: string; right?: ReactNode; children: ReactNode; note?: string }) {
  return (
    <section className="bg-white rounded-xl border border-gray-200 p-3 mx-3 mt-3">
      <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
        <h2 className="text-sm font-bold text-gray-800">{title}</h2>
        {right}
      </div>
      {children}
      {note && <p className="mt-2 text-[11px] leading-snug text-gray-500">{note}</p>}
    </section>
  );
}

function Filtros({
  periodo,
  setPeriodo,
  catFiltro,
  setCatFiltro,
  categorias,
}: {
  periodo: Periodo | null;
  setPeriodo: (p: Periodo) => void;
  catFiltro: string;
  setCatFiltro: (c: string) => void;
  categorias: { id: string; nombre: string }[];
}) {
  return (
    <div className="sticky top-0 z-10 bg-gray-50/95 backdrop-blur px-3 pt-3 pb-1 flex items-center gap-2 overflow-x-auto no-scrollbar">
      {periodo && <Segmented label="Periodo" value={periodo} options={PERIODOS} onChange={setPeriodo} />}
      <select
        aria-label="Categoría"
        value={catFiltro}
        onChange={(e) => setCatFiltro(e.target.value)}
        className="min-w-0 max-w-[11rem] shrink rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs font-semibold text-gray-700"
      >
        <option value="">Categorías</option>
        {categorias.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nombre}
          </option>
        ))}
      </select>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="p-6 text-center text-gray-600">
      <BarChart3 className="w-10 h-10 mx-auto text-gray-300" />
      <p className="mt-3 font-semibold text-gray-800">Todavía no hay pedidos guardados</p>
      <p className="mt-2 text-sm leading-relaxed">
        Cuando hagas un pedido, pulsa <b>Extraer</b> y luego <b>Guardar pedido en el historial</b>. Con cada pedido guardado verás aquí los productos que más pides, cómo cambia con el tiempo y qué toca volver a pedir.
      </p>
    </div>
  );
}

// ── Resumen ─────────────────────────────────────────────────────────────────

function Resumen({ lineas, periodo, today, catFiltro, onProducto }: { lineas: LineaPedido[]; periodo: Periodo; today: string; catFiltro: string; onProducto: (id: string) => void }) {
  const [medida, setMedida] = useState<Medida>('unidades');
  const [porRanking, setPorRanking] = useState<'unidades' | 'veces'>('unidades');
  const [dimReparto, setDimReparto] = useState<'categoria' | 'proveedor'>(catFiltro ? 'proveedor' : 'categoria');
  const [verTodos, setVerTodos] = useState(false);
  const [verTabla, setVerTabla] = useState(false);

  const from = periodStart(periodo, today);
  const enPeriodo = useMemo(() => inPeriod(lineas, from, today), [lineas, from, today]);
  const r = resumen(enPeriodo);

  const primerDia = useMemo(() => lineas.reduce((m, l) => (l.dia < m ? l.dia : m), today), [lineas, today]);
  const desde = from ?? primerDia;
  const gran: Granularidad = periodo === '4s' || periodo === '3m' || (periodo === 'todo' && daysBetween(desde, today) <= 120) ? 'semana' : 'mes';
  const serie = useMemo(() => tendencia(enPeriodo, gran, desde, today, medida), [enPeriodo, gran, desde, today, medida]);

  const rank = useMemo(() => ranking(enPeriodo, porRanking), [enPeriodo, porRanking]);
  const rep = useMemo(() => reparto(enPeriodo, dimReparto), [enPeriodo, dimReparto]);
  const medidaTxt = medida === 'unidades' ? 'unidades' : medida === 'lineas' ? 'productos' : 'pedidos';

  if (enPeriodo.length === 0) {
    return <p className="p-6 text-center text-sm text-gray-500">No hay pedidos guardados en este periodo{catFiltro ? ' para esta categoría' : ''}.</p>;
  }

  return (
    <div>
      <div className="grid grid-cols-3 gap-2 px-3 pt-2">
        <Kpi label="Pedidos" value={fmt(r.pedidos)} />
        <Kpi label="Productos distintos" value={fmt(r.productos)} />
        <Kpi label="Unidades" value={fmt(r.unidades)} />
      </div>

      <Card
        title={`Tendencia por ${gran}`}
        right={
          <Segmented
            label="Medida"
            value={medida}
            onChange={setMedida}
            options={[
              { key: 'unidades', label: 'Unidades' },
              { key: 'lineas', label: 'Productos' },
              { key: 'pedidos', label: 'Pedidos' },
            ]}
          />
        }
        note={medida === 'unidades' ? 'Suma de las cantidades tal cual (cajas, kg, unidades…). Filtra por categoría para comparar cosas del mismo tipo.' : undefined}
      >
        <ColumnChart data={serie} unit={medidaTxt} bucketPrefix={gran === 'semana' ? 'Semana del' : 'Mes:'} />
        <button type="button" onClick={() => setVerTabla((v) => !v)} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-blue-600">
          <Table2 className="w-3.5 h-3.5" /> {verTabla ? 'Ocultar tabla' : 'Ver tabla'}
        </button>
        {verTabla && (
          <table className="mt-2 w-full text-xs">
            <thead>
              <tr className="text-gray-500 text-left">
                <th className="font-medium py-1">{gran === 'semana' ? 'Semana del' : 'Mes'}</th>
                <th className="font-medium py-1 text-right capitalize">{medidaTxt}</th>
              </tr>
            </thead>
            <tbody>
              {[...serie].reverse().map((p) => (
                <tr key={p.key} className="border-t border-gray-100">
                  <td className="py-1 text-gray-700">{p.label}</td>
                  <td className="py-1 text-right tabular-nums text-gray-900">{fmt(p.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card
        title="Lo que más pides"
        right={
          <Segmented
            label="Ordenar por"
            value={porRanking}
            onChange={setPorRanking}
            options={[
              { key: 'unidades', label: 'Cantidad' },
              { key: 'veces', label: 'Veces' },
            ]}
          />
        }
        note="Toca un producto para ver su historial."
      >
        <BarList
          onSelect={onProducto}
          items={(verTodos ? rank : rank.slice(0, 10)).map((x) => ({
            id: x.id,
            label: x.nombre,
            value: porRanking === 'unidades' ? x.unidades : x.veces,
            valueText: porRanking === 'unidades' ? fmt(x.unidades) : `${x.veces} ${x.veces === 1 ? 'vez' : 'veces'}`,
          }))}
        />
        {rank.length > 10 && (
          <button type="button" onClick={() => setVerTodos((v) => !v)} className="mt-2 text-xs font-semibold text-blue-600">
            {verTodos ? 'Ver solo los 10 primeros' : `Ver los ${rank.length}`}
          </button>
        )}
      </Card>

      <Card
        title={dimReparto === 'categoria' ? 'Por categoría' : 'Por proveedor'}
        right={
          <Segmented
            label="Agrupar por"
            value={dimReparto}
            onChange={setDimReparto}
            options={[
              { key: 'categoria', label: 'Categoría' },
              { key: 'proveedor', label: 'Proveedor' },
            ]}
          />
        }
        note="Porcentaje de productos pedidos (cada producto de un pedido cuenta 1), así se puede comparar aunque las unidades sean distintas."
      >
        <BarList
          items={rep.map((x) => ({
            id: x.id,
            label: x.nombre,
            value: x.lineas,
            valueText: `${Math.round(x.share * 100)} % · ${x.lineas}`,
          }))}
        />
      </Card>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 px-2.5 py-2">
      <p className="text-[11px] leading-tight text-gray-500">{label}</p>
      <p className="text-xl font-bold tabular-nums text-gray-900">{value}</p>
    </div>
  );
}

// ── Reposición ──────────────────────────────────────────────────────────────

const ESTADO: Record<EstadoReposicion, { label: string; color: string; Icon: typeof AlertCircle }> = {
  toca: { label: 'Toca pedir', color: '#dc3c3d', Icon: AlertCircle },
  pronto: { label: 'Pronto', color: '#e09a00', Icon: Clock },
  'al-dia': { label: 'Al día', color: '#0aac23', Icon: CheckCircle2 },
  'pocos-datos': { label: 'Pocos datos', color: '#8a8a8a', Icon: HelpCircle },
};

function Reposicion({ lineas, productos, today, onProducto }: { lineas: LineaPedido[]; productos: { id: string; nombre: string }[]; today: string; onProducto: (id: string) => void }) {
  const [verAlDia, setVerAlDia] = useState(false);
  const filas = useMemo(() => reposicion(lineas, productos, today), [lineas, productos, today]);
  const cuenta = (e: EstadoReposicion) => filas.filter((f) => f.estado === e).length;
  const visibles = verAlDia ? filas : filas.filter((f) => f.estado === 'toca' || f.estado === 'pronto');

  return (
    <div>
      <div className="flex gap-2 px-3 pt-2 flex-wrap">
        {(['toca', 'pronto', 'al-dia', 'pocos-datos'] as EstadoReposicion[]).map((e) => {
          const { label, color, Icon } = ESTADO[e];
          return (
            <span key={e} className="inline-flex items-center gap-1 rounded-full bg-white border border-gray-200 px-2.5 py-1 text-xs text-gray-700">
              <Icon className="w-3.5 h-3.5" style={{ color }} aria-hidden />
              {label}: <b className="tabular-nums">{cuenta(e)}</b>
            </span>
          );
        })}
      </div>

      <Card title="Qué toca pedir" note="Se calcula con cada cuántos días sueles pedir cada producto (hacen falta al menos 3 pedidos guardados). «Pronto» = toca en los próximos días.">
        {visibles.length === 0 ? (
          <p className="text-sm text-gray-500 py-2">{filas.length === 0 ? 'Aún no hay productos con pedidos guardados.' : 'Nada pendiente por ahora.'}</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {visibles.map((f) => {
              const { label, color, Icon } = ESTADO[f.estado];
              return (
                <li key={f.id}>
                  <button type="button" onClick={() => onProducto(f.id)} className="w-full flex items-start gap-2.5 py-2 text-left active:bg-gray-50">
                    <Icon className="w-5 h-5 mt-0.5 shrink-0" style={{ color }} aria-hidden />
                    <span className="flex-1 min-w-0">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="font-semibold text-sm text-gray-900 truncate">{f.nombre}</span>
                        <span className="text-[11px] font-semibold text-gray-700 shrink-0">{label}</span>
                      </span>
                      <span className="block text-xs text-gray-500">
                        {f.intervalo ? `Cada ~${f.intervalo} días · ` : `Pedido ${f.veces} ${f.veces === 1 ? 'vez' : 'veces'} · `}
                        último {hace(f.diasDesde)} ({diaCorto(f.ultimo)})
                        {f.proximo && f.estado !== 'toca' ? ` · toca el ${diaCorto(f.proximo)}` : ''}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {filas.length > 0 && (
          <button type="button" onClick={() => setVerAlDia((v) => !v)} className="mt-2 text-xs font-semibold text-blue-600">
            {verAlDia ? 'Ver solo lo pendiente' : `Ver todos (${filas.length})`}
          </button>
        )}
      </Card>
    </div>
  );
}

// ── Historial ───────────────────────────────────────────────────────────────

function Historial({ pedidos, onOpen }: { pedidos: PedidoGuardado[]; onOpen: (id: string) => void }) {
  const [limite, setLimite] = useState(60);
  const grupos = useMemo(() => {
    const out: { dia: string; items: PedidoGuardado[] }[] = [];
    for (const p of [...pedidos].sort((a, b) => (a.dia === b.dia ? b.fecha.localeCompare(a.fecha) : b.dia.localeCompare(a.dia))).slice(0, limite)) {
      const last = out[out.length - 1];
      if (last?.dia === p.dia) last.items.push(p);
      else out.push({ dia: p.dia, items: [p] });
    }
    return out;
  }, [pedidos, limite]);

  return (
    <div className="px-3 pt-1">
      {grupos.map((g) => (
        <section key={g.dia}>
          <h3 className="mt-3 mb-1 text-xs font-bold uppercase tracking-wide text-gray-500">{diaLargo(g.dia)}</h3>
          <ul className="space-y-1.5">
            {g.items.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => onOpen(p.id)} className="w-full bg-white rounded-xl border border-gray-200 px-3 py-2.5 text-left active:bg-gray-50">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold text-sm text-gray-900 truncate">{p.categoriaNombres.join(', ') || 'Pedido'}</span>
                    <span className="text-xs text-gray-500 shrink-0 tabular-nums">{new Date(p.fecha).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}</span>
                  </span>
                  <span className="block text-xs text-gray-500">
                    {productosTxt(p.lineas)}{p.proveedorNombre ? ` · ${p.proveedorNombre}` : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {pedidos.length > limite && (
        <button type="button" onClick={() => setLimite((l) => l + 60)} className="mt-3 w-full py-2 text-sm font-semibold text-blue-600">
          Ver más
        </button>
      )}
    </div>
  );
}

// ── sheets ──────────────────────────────────────────────────────────────────

function Sheet({ title, subtitle, onClose, children, footer }: { title: string; subtitle?: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={title} className="relative w-full max-w-md max-h-[88dvh] flex flex-col bg-white rounded-t-2xl shadow-2xl">
        <div className="flex items-start gap-2 px-4 pt-4 pb-2 border-b border-gray-100">
          <div className="flex-1 min-w-0">
            <h2 className="font-bold text-gray-900 truncate">{title}</h2>
            {subtitle && <p className="text-xs text-gray-500">{subtitle}</p>}
          </div>
          <button type="button" aria-label="Cerrar" onClick={onClose} className="p-1.5 -mr-1.5 rounded-full text-gray-500 hover:bg-gray-100">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-2">{children}</div>
        {footer && (
          <div className="px-3 pt-2 border-t border-gray-100" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.75rem)' }}>
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

function PedidoSheet({ pedido, lineas, onClose, onRepeat }: { pedido?: PedidoGuardado; lineas: LineaPedido[]; onClose: () => void; onRepeat: Props['onRepeat'] }) {
  const [copied, setCopied] = useState(false);
  const [editDia, setEditDia] = useState(false);
  if (!pedido) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pedido.texto);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = pedido.texto;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const borrar = async () => {
    if (!window.confirm('¿Borrar este pedido del historial? Dejará de contar en el análisis.')) return;
    await deleteOrder(pedido.id);
    onClose();
  };

  const ordenadas = [...lineas].sort((a, b) => a.categoriaNombre.localeCompare(b.categoriaNombre, 'es') || a.nombre.localeCompare(b.nombre, 'es'));

  return (
    <Sheet
      title={pedido.categoriaNombres.join(', ') || 'Pedido'}
      subtitle={`${diaLargo(pedido.dia)} · ${new Date(pedido.fecha).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}${pedido.proveedorNombre ? ` · ${pedido.proveedorNombre}` : ''}`}
      onClose={onClose}
      footer={
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => onRepeat(pedido, lineas)} className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold active:bg-blue-700">
              <RotateCcw className="w-4 h-4" /> Repetir pedido
            </button>
            <button type="button" onClick={copy} className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-gray-100 text-gray-800 text-sm font-bold active:bg-gray-200">
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />} {copied ? 'Copiado' : 'Copiar texto'}
            </button>
          </div>
          <div className="flex items-center justify-between gap-2">
            {editDia ? (
              <label className="flex items-center gap-2 text-sm text-gray-700">
                Fecha:
                <input
                  type="date"
                  defaultValue={pedido.dia}
                  max={toDia(new Date())}
                  onChange={async (e) => {
                    if (e.target.value) {
                      await changeOrderDay(pedido.id, e.target.value);
                      setEditDia(false);
                    }
                  }}
                  className="border border-gray-300 rounded-lg px-2 py-1 text-sm"
                />
              </label>
            ) : (
              <button type="button" onClick={() => setEditDia(true)} className="flex items-center gap-1.5 px-2 py-1.5 text-sm font-semibold text-gray-600">
                <CalendarDays className="w-4 h-4" /> Cambiar fecha
              </button>
            )}
            <button type="button" onClick={borrar} className="flex items-center gap-1.5 px-2 py-1.5 text-sm font-semibold text-red-600">
              <Trash2 className="w-4 h-4" /> Borrar
            </button>
          </div>
        </div>
      }
    >
      <p className="text-xs text-gray-500 mb-1">{productosTxt(lineas.length)}</p>
      <ul className="divide-y divide-gray-100">
        {ordenadas.map((l) => (
          <li key={l.id} className="flex items-baseline justify-between gap-3 py-1.5">
            <span className="text-sm text-gray-900 min-w-0 truncate">
              {l.nombre}
              {l.subgrupoNombre && <span className="text-gray-400"> · {l.subgrupoNombre}</span>}
            </span>
            <span className="text-sm font-semibold tabular-nums text-gray-900 shrink-0">{cantidadTxt(l)}</span>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function ProductoSheet({ productoId, lineas, today, onClose }: { productoId: string; lineas: LineaPedido[]; today: string; onClose: () => void }) {
  const actual = useStore((s) => s.productos.find((p) => p.id === productoId));
  const ordenadas = [...lineas].sort((a, b) => b.dia.localeCompare(a.dia));
  const nombre = actual?.nombre ?? ordenadas[0]?.nombre ?? 'Producto';
  const rep = reposicion(lineas, [{ id: productoId, nombre }], today)[0];
  const total = lineas.reduce((s, l) => s + (l.cantidadNum ?? 0), 0);

  return (
    <Sheet title={nombre} subtitle={ordenadas[0]?.categoriaNombre} onClose={onClose}>
      <div className="grid grid-cols-3 gap-2 my-1">
        <Kpi label="Veces" value={fmt(new Set(lineas.map((l) => l.pedidoId)).size)} />
        <Kpi label="Cantidad total" value={fmt(total)} />
        <Kpi label="Cada" value={rep?.intervalo ? `~${rep.intervalo} d` : '—'} />
      </div>
      {rep && (
        <p className="text-xs text-gray-500 mb-2">
          Último pedido {hace(rep.diasDesde)}
          {rep.proximo ? ` · próximo previsto ${diaCorto(rep.proximo)}` : ''}
        </p>
      )}
      <ul className="divide-y divide-gray-100">
        {ordenadas.map((l) => (
          <li key={l.id} className="flex items-baseline justify-between py-1.5">
            <span className="text-sm text-gray-700">{diaLargo(l.dia)}</span>
            <span className="text-sm font-semibold tabular-nums" style={{ color: INK.text }}>
              {cantidadTxt(l)}
            </span>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
