import { BrowserRouter, Navigate, Routes, Route } from 'react-router-dom';
import TicketList from './components/TicketList.jsx';
import LoginPanel from './components/LoginPanel.jsx';
import AdminPanel from './components/AdminPanel.jsx';
import PaymentPage from './components/PaymentPage.jsx';
import Chat from './components/Chat.jsx';
import { useAuth } from './hooks/useAuth.js';
import './index.css';

// Защищённый маршрут доступен только после входа в систему
function ProtectedRoute({ children }) {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? children : <Navigate to="/login" replace />;
}

// Маршрут администратора дополнительно проверяет роль пользователя
function AdminRoute({ children }) {
  const { isAuthenticated, isAdmin } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPanel />} />
        <Route
          path="/admin"
          element={(
            <AdminRoute>
              <AdminPanel />
            </AdminRoute>
          )}
        />
        <Route
          path="/payment/:ticketId"
          element={(
            <ProtectedRoute>
              <PaymentPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/chat"
          element={(
            <ProtectedRoute>
              <Chat />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/"
          element={(
            <ProtectedRoute>
              <TicketList />
            </ProtectedRoute>
          )}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
