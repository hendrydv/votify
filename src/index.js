import React, { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter as Router, Navigate, Route, Routes } from 'react-router-dom';
import '@fontsource/bebas-neue';
import '@fontsource-variable/rubik';
import './index.css';
import './App.css';
import Voter from './Pages/Voter';

// Stemmers hoeven de code van het dashboard niet te laden.
const Dashboard = lazy(() => import('./Pages/Dashboard'));

ReactDOM.createRoot(document.getElementById('root')).render(
    <Router>
        <Suspense fallback={null}>
            <Routes>
                <Route path="/" element={<Voter />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/create" element={<Navigate to="/dashboard" replace />} />
                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </Suspense>
    </Router>
);
