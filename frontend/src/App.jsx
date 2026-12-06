import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { LanguageProvider } from './context/LanguageContext';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { CustomerMarketplacePage } from './pages/CustomerMarketplacePage';
import { CustomerBookingsPage } from './pages/CustomerBookingsPage';
import { BookingDetailPage } from './pages/BookingDetailPage';
import { WalletPage } from './pages/WalletPage';
import { ReceiptPage } from './pages/ReceiptPage';
import { PublicTrackPage } from './pages/PublicTrackPage';
import { ProviderDashboardPage } from './pages/ProviderDashboardPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminBookingsPage } from './pages/AdminBookingsPage';
import { AdminProvidersPage } from './pages/AdminProvidersPage';
import { AdminServicesPage } from './pages/AdminServicesPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ProfilePage } from './pages/ProfilePage';

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <SocketProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/track" element={<PublicTrackPage />} />
              <Route path="/track/:trackingNumber" element={<PublicTrackPage />} />

              <Route
                path="/marketplace"
                element={
                  <ProtectedRoute allowedRoles={['Customer']}>
                    <CustomerMarketplacePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/bookings"
                element={
                  <ProtectedRoute allowedRoles={['Customer']}>
                    <CustomerBookingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/bookings/:id"
                element={
                  <ProtectedRoute allowedRoles={['Customer', 'Provider', 'Admin']}>
                    <BookingDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/wallet"
                element={
                  <ProtectedRoute allowedRoles={['Customer', 'Provider']}>
                    <WalletPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/receipt/:bookingId"
                element={
                  <ProtectedRoute allowedRoles={['Customer', 'Provider', 'Admin']}>
                    <ReceiptPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/provider"
                element={
                  <ProtectedRoute allowedRoles={['Provider']}>
                    <ProviderDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={['Admin']}>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/bookings"
                element={
                  <ProtectedRoute allowedRoles={['Admin']}>
                    <AdminBookingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/providers"
                element={
                  <ProtectedRoute allowedRoles={['Admin']}>
                    <AdminProvidersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/services"
                element={
                  <ProtectedRoute allowedRoles={['Admin']}>
                    <AdminServicesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/users"
                element={
                  <ProtectedRoute allowedRoles={['Admin']}>
                    <AdminUsersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/notifications"
                element={
                  <ProtectedRoute allowedRoles={['Customer', 'Provider', 'Admin']}>
                    <NotificationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute allowedRoles={['Customer', 'Provider', 'Admin']}>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </SocketProvider>
      </AuthProvider>
    </LanguageProvider>
  );
}
