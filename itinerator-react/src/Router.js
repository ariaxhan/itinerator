import React from 'react';
import { Route, BrowserRouter as Router, Routes, useLocation, useParams } from 'react-router-dom';

import Home from './pages/Home';
import Quiz from './pages/Quiz';
import Results from './pages/Results';
import Surprise from './pages/Surprise';
import Login from './pages/Login';
import SignUp from './pages/SignUp';
import Profile from './pages/Profile';
import RegexMatcher from './components/RegexMatcher';
import Dashboard from './pages/Dashboard';
import AtlasMockup from './pages/AtlasMockup';

function ResultsRoute() {
  const { quizId } = useParams();
  const location = useLocation();
  return <Results key={`${quizId}:${location.search}`} />;
}

const RouterComponent = () => {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/quiz" element={<Quiz />} />
			  <Route path="/results/:quizId" element={<ResultsRoute />} />
        <Route path="/surprise" element={<Surprise />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/mockup/codex" element={<Dashboard demo />} />
        <Route path="/mockup/claude" element={<AtlasMockup />} />
        <Route path="/regex" element={<RegexMatcher />} />
      </Routes>
    </Router>
  );
};

export default RouterComponent;
