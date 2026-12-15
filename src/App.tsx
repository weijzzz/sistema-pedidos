import { useState, useMemo, useCallback } from 'react';
import { useStore, useHydrated } from './store/useStore';
import { CategoryTabs } from './components/CategoryTabs';
import { MainToolbar } from './components/MainToolbar';
import { ProductList } from './components/ProductList';
import { BottomBar } from './components/BottomBar';
import { ExtractionModal } from './components/ExtractionModal';
import { UndoToast, type UndoInfo } from './components/UndoToast';
import { normalizeString } from './utils/normalize';
import { useBackButton } from './utils/useBackButton';
import { ManageView } from './pages/ManageView';
import { StatsView } from './pages/StatsView';
import type { LineaPedido, PedidoGuardado } from './db/db';
import { sortByOrden } from './lib/order';

function App() {
  // Nothing may touch the store before the saved data is loaded, or the
  // starter catalog would be shown (and could be saved) over the real one.
  const hydrated = useHydrated();
  if (!hydrated) {
    return (
      <div className="h-[100dvh] flex items-center justify-center text-sm text-gray-400" aria-busy="true">
        Cargando…
      </div>
    );
  }
  return <MainApp />;
}

function MainApp() {
  const { categorias, productos, subgrupos } = useStore();
  const sortedCats = useMemo(() => sortByOrden(categorias), [categorias]);

  // Estado local de la vista principal
  const [currentView, setCurrentView] = useState<'home' | 'manage' | 'stats'>('home');
  const [selectedCategoriaId, setActiveCategoriaId] = useState<string>(sortedCats[0]?.id || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [showOnlyOrders, setShowOnlyOrders] = useState(false);
  const [isExtractModalOpen, setIsExtractModalOpen] = useState(false);
  const [undo, setUndo] = useState<UndoInfo | null>(null);

  // If the selected category was deleted in Gestión, fall back to the first
  // one instead of showing «Cargando…» forever.
  const activeCategoria = sortedCats.find((c) => c.id === selectedCategoriaId) ?? sortedCats[0];
  const activeCategoriaId = activeCategoria?.id ?? '';

  // Android back: leave Gestión / close the order sheet instead of the app.
  const closeManage = useCallback(() => setCurrentView('home'), []);
  const closeExtract = useCallback(() => setIsExtractModalOpen(false), []);
  useBackButton(currentView === 'manage', closeManage, 'gestion');
  useBackButton(currentView === 'stats', closeManage, 'analisis');
  useBackButton(isExtractModalOpen, closeExtract, 'extraer');
  const clearUndo = useCallback(() => setUndo(null), []);

  // Filtrado de productos
  const filteredProductos = useMemo(() => {
    let filtered = productos.filter((p) => p.categoriaId === activeCategoriaId);

    if (showOnlyOrders) {
      filtered = filtered.filter((p) => p.cantidad !== 0 && p.cantidad !== '');
    }

    if (searchQuery.trim()) {
      const q = normalizeString(searchQuery);
      filtered = filtered.filter((p) => normalizeString(p.nombre).includes(q));
    }

    return filtered;
  }, [productos, activeCategoriaId, searchQuery, showOnlyOrders]);

  const activeSubgrupos = useMemo(
    () => subgrupos.filter((s) => s.categoriaId === activeCategoriaId),
    [subgrupos, activeCategoriaId]
  );

  // «Repetir pedido»: put a saved order's quantities back in the list.
  const repeatOrder = (pedido: PedidoGuardado, lineas: LineaPedido[]) => {
    const current = new Map(useStore.getState().productos.map((p) => [p.id, p.cantidad]));
    const apply = lineas.filter((l) => current.has(l.productoId)).map((l) => [l.productoId, l.cantidad] as [string, number | string]);
    if (apply.length === 0) {
      window.alert('Los productos de este pedido ya no existen en la lista.');
      return;
    }
    const before = apply.map(([id]) => [id, current.get(id)!] as [string, number | string]);
    useStore.getState().restoreCantidades(apply);
    const firstCat = pedido.categoriaIds.find((id) => sortedCats.some((c) => c.id === id));
    if (firstCat) setActiveCategoriaId(firstCat);
    setSearchQuery('');
    setCurrentView('home');
    const missing = lineas.length - apply.length;
    setUndo({
      message: `Pedido cargado: ${apply.length} productos${missing ? ` (${missing} ya no existen)` : ''}`,
      onUndo: () => useStore.getState().restoreCantidades(before),
    });
  };

  if (currentView === 'manage') {
    return <ManageView onBack={closeManage} />;
  }

  if (currentView === 'stats') {
    return <StatsView onBack={closeManage} onRepeat={repeatOrder} />;
  }

  if (!activeCategoria) {
    return (
      <div className="h-[100dvh] flex flex-col items-center justify-center gap-4 p-6 text-center text-gray-600">
        <p>Todavía no hay categorías.</p>
        <button type="button" onClick={() => setCurrentView('manage')} className="px-4 py-2.5 rounded-lg bg-blue-600 text-white font-semibold">
          Crear una en Gestión
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[100dvh] bg-gray-50 max-w-md mx-auto shadow-lg overflow-hidden relative">
      {/* Header / Tabs */}
      <CategoryTabs
        categorias={sortedCats}
        productos={productos}
        activeCategoriaId={activeCategoriaId}
        onSelect={(id) => {
          setActiveCategoriaId(id);
          setSearchQuery('');
        }}
      />

      {/* Search & Filter */}
      <MainToolbar
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        showOnlyOrders={showOnlyOrders}
        setShowOnlyOrders={setShowOnlyOrders}
      />

      {/* List */}
      <ProductList
        key={activeCategoriaId}
        productos={filteredProductos}
        subgrupos={activeSubgrupos}
        unidadPorDefecto={activeCategoria.unidadPorDefecto}
        emptyText={
          searchQuery
            ? `Ningún producto coincide con «${searchQuery}»`
            : showOnlyOrders
              ? 'Todavía no hay nada pedido en esta categoría'
              : 'Esta categoría no tiene productos. Añádelos en Gestión.'
        }
      />

      {/* Spacer for bottom bar */}
      <div className="shrink-0" style={{ height: 'calc(4rem + env(safe-area-inset-bottom, 0px))' }} />

      {/* Bottom Actions */}
      <BottomBar
        activeCategoriaId={activeCategoriaId}
        onExtract={() => setIsExtractModalOpen(true)}
        onManage={() => setCurrentView('manage')}
        onStats={() => setCurrentView('stats')}
        onUndoable={setUndo}
      />

      <UndoToast info={undo} onClose={clearUndo} />

      {/* Modals */}
      <ExtractionModal isOpen={isExtractModalOpen} onClose={closeExtract} initialCategoriaId={activeCategoriaId} />
    </div>
  );
}

export default App;
