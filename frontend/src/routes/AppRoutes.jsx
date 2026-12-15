import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ProtectedRoute from './ProtectedRoute';

import LoginPage from '../pages/LoginPage';
import AdminLayout from '../layouts/AdminLayout';
import StudentLayout from '../layouts/StudentLayout';

import AdminDashboard from '../pages/admin/AdminDashboard';
import CreateExam from '../pages/admin/CreateExam';
import ManageExams from '../pages/admin/ManageExams';
import QuestionBank from '../pages/admin/QuestionBank';
import ExamMonitoring from '../pages/admin/ExamMonitoring';
import StudentActivityDetails from '../pages/admin/StudentActivityDetails';
import StudentManagement from '../pages/admin/StudentManagement';
import AdminProfile from '../pages/admin/AdminProfile';
import StudentResults from '../pages/admin/StudentResults';

import StudentDashboard from '../pages/student/StudentDashboard';
import StudentProfile from '../pages/student/StudentProfile';
import ExamInterface from '../pages/student/ExamInterface';
import ResultPage from '../pages/student/ResultPage';

function RootRedirect() {
  const { isAuthenticated, role } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <Navigate to={role === 'ADMIN' ? '/admin' : '/student'} replace />;
}

export default function AppRoutes() {
  const { isAuthenticated, role } = useAuth();

  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route
        path="/login"
        element={
          isAuthenticated ? (
            <Navigate to={role === 'ADMIN' ? '/admin' : '/student'} replace />
          ) : (
            <LoginPage />
          )
        }
      />

      {/* Admin Portal Routes */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRole="ADMIN">
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminDashboard />} />
        <Route path="create-exam" element={<CreateExam />} />
        <Route path="exams" element={<ManageExams />} />
        <Route path="questions" element={<QuestionBank />} />
        <Route path="monitoring" element={<ExamMonitoring />} />
        <Route path="monitoring/:attemptId" element={<StudentActivityDetails />} />
        <Route path="students" element={<StudentManagement />} />
        <Route path="results" element={<StudentResults />} />
        <Route path="profile" element={<AdminProfile />} />
      </Route>

      {/* Student Portal Routes */}
      <Route
        path="/student"
        element={
          <ProtectedRoute allowedRole="STUDENT">
            <StudentLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<StudentDashboard />} />
        <Route path="results" element={<ResultPage />} />
        <Route path="results/:resultId" element={<ResultPage />} />
        <Route path="profile" element={<StudentProfile />} />
      </Route>

      {/* Distraction-free Mandatory Fullscreen Examination Screen */}
      <Route
        path="/student/exam/:examId"
        element={
          <ProtectedRoute allowedRole="STUDENT">
            <ExamInterface />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
