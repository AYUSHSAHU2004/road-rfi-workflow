import { Route, Routes } from 'react-router-dom';
import Home from './pages/Home.jsx';
import NotFound from './pages/NotFound.jsx';
import Placeholder from './pages/Placeholder.jsx';

/** Route table. Placeholder pages are replaced as their phases are built. */
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Placeholder title="Login" />} />
      <Route path="/rfis" element={<Placeholder title="RFIs" />} />
      <Route path="/rfis/new" element={<Placeholder title="New RFI" />} />
      <Route path="/rfis/:id" element={<Placeholder title="RFI details" />} />
      <Route path="/queue" element={<Placeholder title="Inspection queue" />} />
      <Route path="/dashboard" element={<Placeholder title="Dashboard" />} />
      <Route path="/strip" element={<Placeholder title="Strip view" />} />
      <Route path="/stuck" element={<Placeholder title="Stuck stretches" />} />
      <Route path="/plans" element={<Placeholder title="Plans" />} />
      <Route path="/admin/*" element={<Placeholder title="Admin" />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
