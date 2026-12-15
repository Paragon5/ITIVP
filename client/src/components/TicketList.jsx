import { useState, useEffect, useCallback } from 'react';
import TicketItem from './TicketItem.jsx';
import TicketForm from './TicketForm.jsx';
import { evaluateTicket } from '../utils/prize.js';
import { useAuth } from '../hooks/useAuth.js';
import { useNavigate } from 'react-router-dom';
import {
  fetchTickets,
  deleteTicket,
  purchaseTickets,
  updateTicket,
  exportTicketsCsv
} from '../api.js';

const STATUS_OPTIONS = [
  { value: 'all', label: 'Все' },
  { value: 'active', label: 'Активные' },
  { value: 'winner', label: 'Выигрышные' },
  { value: 'expired', label: 'Истёкшие' }
];

const PAGE_SIZE = 10;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default function TicketList({ tickets: initialTicketsProp } = {}) {
  const providedTickets = Array.isArray(initialTicketsProp) ? initialTicketsProp : null;
  const [tickets, setTickets] = useState(providedTickets || []);
  const useServerMode = !providedTickets;
  const { currentUser, logout, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [filterStatus, setFilterStatus] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const [editingId, setEditingId] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState(currentUser ? currentUser.email : '');
  const [cartQuantity, setCartQuantity] = useState(1);
  const [checkoutError, setCheckoutError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(searchInput), 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadPage = useCallback(
    async (nextOffset, replace, signal) => {
      if (!useServerMode) return;
      try {
        if (replace) setLoading(true);
        else setLoadingMore(true);
        setError(null);

        const params = { limit: PAGE_SIZE, offset: nextOffset };
        if (filterStatus !== 'all') params.status = filterStatus;
        if (searchQuery.trim()) params.search = searchQuery.trim();

        const data = await fetchTickets(params, signal);
        const list = Array.isArray(data) ? data : [];

        setTickets((prev) => (replace ? list : [...prev, ...list]));
        setHasMore(list.length === PAGE_SIZE);
        setOffset(nextOffset + list.length);
      } catch (err) {
        if (/cancel/i.test(err?.message || '') || err?.name === 'CanceledError' || err?.name === 'AbortError') return;
        setError(err.message || 'Ошибка загрузки данных');
        throw err;
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [filterStatus, searchQuery, useServerMode]
  );

  useEffect(() => {
    if (!useServerMode) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    let cancelled = false;

    (async () => {
      let attempt = 0;
      while (attempt < 3 && !cancelled) {
        try {
          await loadPage(0, true, controller.signal);
          break;
        } catch (err) {
          if (controller.signal.aborted || /cancel/i.test(err?.message || '')) break;
          attempt += 1;
          if (attempt < 3) await sleep(500 * attempt);
          else setError(err?.message || 'Не удалось загрузить данные');
        }
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [filterStatus, searchQuery, retryCount, loadPage, useServerMode]);

  const handleRetry = () => setRetryCount((c) => c + 1);
  const handleLoadMore = () => { if (!loadingMore && hasMore) loadPage(offset, false, new AbortController().signal).catch(() => {}); };

  const handleOpenCheckout = () => {
    setFirstName(currentUser ? currentUser.firstName || '' : '');
    setLastName(currentUser ? currentUser.lastName || '' : '');
    setEmail(currentUser ? currentUser.email : '');
    setIsCheckoutOpen(true);
    setShowMobileMenu(false);
  };

  const handleCloseCheckout = () => { setIsCheckoutOpen(false); setCheckoutError(''); };

  const handleConfirmPurchase = async () => {
    const owner = `${firstName.trim()} ${lastName.trim()}`.trim() || currentUser.email;
    if (!email) { setCheckoutError('Укажите E-mail'); return; }
    if (!emailRegex.test(email.trim())) { setCheckoutError('Введите корректный E-mail'); return; }
    try {
      await purchaseTickets({ owner, email: email.trim(), quantity: cartQuantity });
      setIsCheckoutOpen(false); setCheckoutError(''); setCartQuantity(1);
      await loadPage(0, true, null);
    } catch (err) { setCheckoutError(err.message || 'Не удалось оформить покупку'); }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Удалить этот билет?')) return;
    const index = tickets.findIndex((t) => t.id === id);
    const backup = index >= 0 ? tickets[index] : null;
    setTickets((prev) => prev.filter((t) => t.id !== id));
    try { await deleteTicket(id); }
    catch (err) {
      if (backup) setTickets((prev) => { const copy = [...prev]; copy.splice(Math.min(index, copy.length), 0, backup); return copy; });
      setError(err.message || 'Не удалось удалить билет');
    }
  };

  const handleUpdate = async (updated) => {
    const evaluated = evaluateTicket(updated.numbers, updated.purchaseDate);
    const normalized = { ...updated, status: evaluated.status, prizeAmount: evaluated.prizeAmount };
    const previous = tickets.find((t) => t.id === updated.id);
    setTickets((prev) => prev.map((t) => (t.id === updated.id ? { ...normalized, _pending: true } : t)));
    setEditingId(null);
    try {
      const saved = await updateTicket(normalized.id, { owner: normalized.owner, numbers: normalized.numbers });
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? saved : t)));
    } catch (err) {
      if (previous) setTickets((prev) => prev.map((t) => (t.id === updated.id ? previous : t)));
      setError(err.message || 'Не удалось обновить билет');
    }
  };

  const handleExport = async () => {
    setExporting(true); setError(null);
    try {
      const params = {};
      if (filterStatus !== 'all') params.status = filterStatus;
      if (searchQuery.trim()) params.search = searchQuery.trim();
      const blob = await exportTicketsCsv(params);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = `tickets_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    } catch (err) { setError(err.message || 'Не удалось экспортировать билеты'); }
    finally { setExporting(false); }
  };

  const editingTicket = editingId != null ? tickets.find((t) => t.id === editingId) : null;

  const userDisplayName = currentUser ? `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.email : '';
  const userRole = currentUser?.role === 'admin' ? 'Админ' : 'Пользователь';

  return (
    <div className="app">
      {/* Mobile menu overlay */}
      {showMobileMenu && <div className="mobile-menu-overlay" onClick={() => setShowMobileMenu(false)}></div>}

      <header className="top-bar ticket-topbar">
        <div className="top-left">
          <button className="btn-create" type="button" onClick={handleOpenCheckout}>Купить билет</button>
          <button type="button" className="secondary" onClick={() => navigate('/chat')}>Чат</button>
          {isAdmin && <button type="button" className="secondary" onClick={() => navigate('/admin')}>Админка</button>}
        </div>
        <div className="top-right">
          <div className="pc-user-area">
            <span className="user-chip">{currentUser ? `${currentUser.firstName || currentUser.email} · ${currentUser.role === 'admin' ? 'Админ' : 'Пользователь'}` : ''}</span>
            <button type="button" className="secondary" onClick={() => { logout(); navigate('/login', { replace: true }); }}>Выход</button>
          </div>
          <button type="button" className="mobile-menu-btn" onClick={() => setShowMobileMenu(true)} aria-label="Меню">☰</button>
        </div>

        {showMobileMenu && (
          <div className="mobile-menu-dropdown">
            <div className="mobile-menu-header">
              <span className="mobile-menu-user-name">{userDisplayName || 'Гость'}</span>
              <span className="mobile-menu-user-role">{userRole}</span>
            </div>
            <div className="mobile-menu-divider"></div>
            <div className="mobile-menu-section">
              <label className="mobile-menu-label">Фильтр</label>
              <select className="mobile-menu-select" value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); setShowMobileMenu(false); }}>
                {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div className="mobile-menu-section">
              <label className="mobile-menu-label">Поиск</label>
              <input className="mobile-menu-input" type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Поиск по владельцу" />
            </div>
            <div className="mobile-menu-divider"></div>
            <button className="mobile-menu-item" onClick={() => { navigate('/chat'); setShowMobileMenu(false); }}>💬 Чат</button>
            {isAdmin && <button className="mobile-menu-item" onClick={() => { navigate('/admin'); setShowMobileMenu(false); }}>⚙️ Админка</button>}
            <button className="mobile-menu-item danger" onClick={() => { logout(); navigate('/login', { replace: true }); }}>🚪 Выход</button>
            <div className="mobile-menu-divider"></div>
            <button className="mobile-menu-item" onClick={handleExport} disabled={exporting}>
              {exporting ? 'Формирование CSV…' : '📥 Экспорт CSV'}
            </button>
          </div>
        )}
      </header>

      {editingTicket && (
        <TicketForm initialData={editingTicket} onUpdate={handleUpdate} onCancelEdit={() => setEditingId(null)} />
      )}

      {error && (
        <div className="msg msg-error" style={{ margin: '12px 0', maxWidth: '760px', marginLeft: 'auto', marginRight: 'auto' }}>
          {error}
          <button type="button" className="secondary" style={{ marginLeft: 12 }} onClick={handleRetry}>Повторить</button>
        </div>
      )}

      {loading ? (
        <div className="loading" style={{ textAlign: 'center', padding: '40px' }}>Загрузка билетов…</div>
      ) : (
        <div className="content">
          <div className="list-wrap">
            <ul className="tickets">
              {tickets.length === 0 ? (
                <li className="empty" style={{ textAlign: 'center', padding: '40px', color: '#6b7280' }}>Билетов не найдено.</li>
              ) : (
                tickets.map((ticket) => (
                  <TicketItem
                    key={ticket.id}
                    ticket={ticket}
                    onDelete={handleDelete}
                    onEdit={(t) => setEditingId(t.id)}
                  />
                ))
              )}
            </ul>
            {hasMore && (
              <div style={{ textAlign: 'center', marginTop: 12 }}>
                <button type="button" className="secondary" onClick={handleLoadMore} disabled={loadingMore}>
                  {loadingMore ? 'Загрузка…' : 'Загрузить ещё'}
                </button>
              </div>
            )}
          </div>

          <aside className="filter-wrap desktop-only">
            <p className="filter-label">Фильтр и экспорт</p>
            <select className="filter-select" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <input className="filter-search" type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Поиск по владельцу" />
            <button type="button" className="export-button" onClick={handleExport} disabled={exporting}>
              {exporting ? 'Формирование CSV…' : 'Экспорт CSV'}
            </button>
            <p className="filter-hint">Экспортирует список с учётом статуса и поиска.</p>
          </aside>
        </div>
      )}

      {isCheckoutOpen && (
        <div className="modal-overlay" onClick={handleCloseCheckout}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            {checkoutError && <div className="modal-error">{checkoutError}</div>}
            <h2>Оформление покупки</h2>
            <div className="modal-fields">
              <div className="modal-field"><label>Имя</label><input type="text" value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Иван" required /></div>
              <div className="modal-field"><label>Фамилия</label><input type="text" value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Иванов" required /></div>
              <div className="modal-field"><label>E-mail</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ivanov@gmail.com" required /></div>
              <div className="modal-field">
                <label>Количество билетов</label>
                <div className="cart-qty-controls">
                  <button type="button" className="cart-qty-btn" onClick={() => setCartQuantity((q) => Math.max(1, q - 1))}>−</button>
                  <input className="cart-qty" type="number" min="1" value={cartQuantity} onChange={(e) => { const v = parseInt(e.target.value, 10); if (!isNaN(v) && v >= 1) setCartQuantity(v); }} />
                  <button type="button" className="cart-qty-btn" onClick={() => setCartQuantity((q) => q + 1)}>+</button>
                </div>
              </div>
            </div>
            <div className="modal-summary">
              <p><strong>Владелец:</strong> {`${firstName} ${lastName}`.trim() || currentUser?.email || '—'}</p>
              <p><strong>E-mail:</strong> {email || '—'}</p>
              <p><strong>Стоимость за билет:</strong> 5 BYN</p>
              <p><strong>Итого:</strong> {cartQuantity * 5} BYN</p>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn secondary" onClick={handleCloseCheckout}>Отмена</button>
              <button type="button" className="btn-create" onClick={handleConfirmPurchase}>Оплатить</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}