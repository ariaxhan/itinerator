import React from 'react';
import { Link } from 'react-router-dom';
import '../css/dashboard.css';

export default function Home() {
  return <div className="library"><nav><Link className="brand" to="/">Itinerator</Link><Link to="/dashboard">My itineraries</Link><Link className="account" to="/login">Account</Link></nav><main><h1>What should I do today?</h1><p>AI-powered itineraries, imagined by you.</p><p><Link className="primary" to="/quiz">Take the quiz</Link> <Link className="primary" to="/surprise">Surprise me</Link></p><p><Link to="/dashboard">Open your itinerary library</Link></p><p><Link to="/mockup/codex">Dashboard demo (Codex)</Link> · <Link to="/mockup/claude">Dashboard demo (Claude)</Link></p><footer><a href="https://ko-fi.com/ariaxhan" target="_blank" rel="noreferrer">Support this project</a></footer></main></div>;
}
