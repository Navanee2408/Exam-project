import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { ExamPortalProvider } from './context/ExamPortalContext';
import ToastNotification from './components/ToastNotification';
import AppRoutes from './routes/AppRoutes';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <ExamPortalProvider>
            <AppRoutes />
            <ToastNotification />
          </ExamPortalProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
