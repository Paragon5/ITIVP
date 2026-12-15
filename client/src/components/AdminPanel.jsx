import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import {
  fetchAdminStats,
  fetchAdminUsers,
  fetchAdminTickets,
  exportTicketsCsv
} from '../api.js';

const STATUS_LABELS = {
  active: 'Активен',
  winner: 'Выигрышный',
  expired: 'Истёк'
};

export default function AdminPanel() {
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();

  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (statusFilter !== 'all') params.status = statusFilter;
      if (search.trim()) params.search = search.trim();

      const [statsData, usersData, ticketsData] = await Promise.all([
        fetchAdminStats(),
        fetchAdminUsers(),
        fetchAdminTickets(params)
      ]);

      setStats(statsData);
      setUsers(usersData);
      setTickets(ticketsData);
    } catch (err) {
      setError(err.message || 'Ошибка загрузки данных администратора');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Экспорт отфильтрованного списка билетов в CSV через blob-ответ API
  const handleExport = async () => {
    setExporting(true);
    try {
      const params = {};
      if (statusFilter !== 'all') params.status = statusFilter;
      if (search.trim()) params.search = search.trim();
      const blob = await exportTicketsCsv(params);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `tickets_admin_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || 'Не удалось экспортировать билеты');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="app">
      <header className="top-bar">
        <div className="top-left">
          <button type="button" className="secondary" onClick={() => navigate('/')}>
            К билетам
          </button>
          <button type="button" className="secondary" onClick={() => navigate('/chat')}>
            Чат и опросы
          </button>
          <span className="page-title">Панель администратора</span>
        </div>
        <div className="top-right">
          <span className="user-chip">{currentUser?.email}</span>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              logout();
              navigate('/login', { replace: true });
            }}
          >
            Выход
          </button>
        </div>
      </header>

      {error && <div className="msg msg-error" style={{ marginBottom: 12 }}>{error}</div>}

      {stats && (
        <section className="stats-grid">
          <div className="stat-card">
            <span className="stat-label">Всего билетов</span>
            <span className="stat-value">{stats.totalTickets}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Активные</span>
            <span className="stat-value">{stats.byStatus.active}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Выигрышные</span>
            <span className="stat-value">{stats.byStatus.winner}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Истёкшие</span>
            <span className="stat-value">{stats.byStatus.expired}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Сумма призов</span>
            <span className="stat-value">{Number(stats.totalPrize).toLocaleString('ru-RU')} BYN</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Пользователей</span>
            <span className="stat-value">{users.length}</span>
          </div>
        </section>
      )}

      <div className="admin-layout">
        <section className="admin-section">
          <div className="section-head">
            <h2>Пользователи</h2>
          </div>
          <div className="admin-list">
            {users.map((user) => (
              <div key={user.id} className="admin-row">
                <div className="admin-row-main">
                  <strong>{user.email}</strong>
                  <span className={`badge ${user.role === 'admin' ? 'badge-role-admin' : 'badge-role-user'}`}>
                    {user.role === 'admin' ? 'Администратор' : 'Пользователь'}
                  </span>
                </div>
                <span className="admin-meta">
                  ID {user.id} · регистрация {new Date(user.createdAt).toLocaleDateString('ru-RU')}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="admin-section admin-tickets-section">
          <div className="section-head">
            <h2>Все билеты</h2>
            <div className="admin-filters">
              <select
                className="filter-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">Все статусы</option>
                <option value="active">Активные</option>
                <option value="winner">Выигрышные</option>
                <option value="expired">Истёкшие</option>
              </select>
              <input
                className="filter-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск по владельцу"
              />
              <button
                type="button"
                className="secondary"
                onClick={handleExport}
                disabled={exporting}
              >
                {exporting ? 'Экспорт…' : 'Экспорт CSV'}
              </button>
            </div>
          </div>

          {loading ? (
            <p className="loading-inline">Загрузка данных…</p>
          ) : tickets.length === 0 ? (
            <p className="empty">Билеты не найдены.</p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Владелец</th>
                    <th>Числа</th>
                    <th>Статус</th>
                    <th>Приз</th>
                    <th>Оплата</th>
                  </tr>
                </thead>
                <tbody>
                  {tickets.map((ticket) => (
                    <tr key={ticket.id}>
                      <td data-label="ID">{ticket.id}</td>
                      <td data-label="Владелец">{ticket.owner}</td>
                      <td data-label="Числа" className="mono">{ticket.numbers.join(', ')}</td>
                      <td data-label="Статус">
                        <span className={`badge badge-${ticket.status}`}>
                          {STATUS_LABELS[ticket.status]}
                        </span>
                      </td>
                      <td data-label="Приз">{Number(ticket.prizeAmount).toFixed(2)}</td>
                      <td data-label="Оплата">
                        <span className={`badge badge-payment-${ticket.paymentStatus}`}>
                          {ticket.paymentStatus === 'paid' ? 'Оплачено' : 'Ожидает'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
