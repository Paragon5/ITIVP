import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { fetchTicket, payTicket } from '../api.js';

export default function PaymentPage() {
  const { ticketId } = useParams();
  const navigate = useNavigate();
  const { currentUser, logout } = useAuth();

  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const data = await fetchTicket(ticketId);
        if (!cancelled) setTicket(data);
      } catch (err) {
        if (!cancelled) setError(err.message || 'Не удалось загрузить билет');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ticketId]);

  const handlePay = async () => {
    setPaying(true);
    setError('');
    try {
      const result = await payTicket(ticketId, { paymentAmount: 5 });
      setTicket(result.ticket);
      setMessage(result.message || 'Оплата прошла успешно');
    } catch (err) {
      setError(err.message || 'Не удалось выполнить оплату');
    } finally {
      setPaying(false);
    }
  };

  const isPaid = ticket?.paymentStatus === 'paid';

  return (
    <div className="app">
      <header className="top-bar">
        <div className="top-left">
          <button type="button" className="secondary" onClick={() => navigate('/')}>
            К списку билетов
          </button>
          <button type="button" className="secondary" onClick={() => navigate('/chat')}>
            Чат и опросы
          </button>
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

      <main className="payment-page">
        <div className="payment-card">
          <h2>Оплата лотерейного билета</h2>

          {loading && <p>Загрузка данных билета…</p>}
          {error && <div className="msg msg-error">{error}</div>}
          {message && <div className="msg msg-success">{message}</div>}

          {ticket && (
            <>
              <p><strong>Владелец:</strong> {ticket.owner}</p>
              <p><strong>Номер билета:</strong> {ticket.id}</p>
              <p><strong>Числа:</strong> {ticket.numbers.join(', ')}</p>
              <p><strong>Дата покупки:</strong> {new Date(ticket.purchaseDate).toLocaleString('ru-RU')}</p>
              <p><strong>Сумма к оплате:</strong> {Number(ticket.paymentAmount || 5).toFixed(2)} BYN</p>
              <p>
                <strong>Статус оплаты:</strong>{' '}
                <span className={`badge badge-payment-${isPaid ? 'paid' : 'pending'}`}>
                  {isPaid ? 'Оплачено' : 'Ожидает оплаты'}
                </span>
              </p>

              {!isPaid && (
                <div className="payment-actions">
                  <button
                    type="button"
                    className="btn primary"
                    onClick={handlePay}
                    disabled={paying}
                  >
                    {paying ? 'Оплата…' : 'Оплатить 5 BYN'}
                  </button>
                </div>
              )}

              {isPaid && (
                <div className="msg msg-success">
                  Билет оплачен. Он доступен в списке ваших билетов.
                </div>
              )}
            </>
          )}

          <div className="payment-nav" style={{ marginTop: 20 }}>
            <Link to="/" className="btn secondary">Вернуться к списку билетов</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
