import { useEffect, useState } from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import axios from "axios";
import Landing from "./components/Landing";
import Dashboard from "./components/Dashboard";
import { Toaster } from "./components/ui/sonner";
import { WorkspaceProvider } from "./contexts/WorkspaceContext";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function App() {
  const [user, setUser] = useState(null);

  useEffect(() => {
    // Initial auth ping so WorkspaceProvider loads if the user is already signed in
    axios
      .get(`${API}/auth/me`, {
        withCredentials: true,
        validateStatus: (s) => (s >= 200 && s < 300) || s === 401,
      })
      .then((res) => {
        if (res.status !== 401) setUser(res.data);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="App">
      <WorkspaceProvider user={user}>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Landing onAuthed={setUser} />} />
            <Route path="/dashboard" element={<Dashboard user={user} setUser={setUser} />} />
          </Routes>
          <Toaster position="top-center" richColors />
        </BrowserRouter>
      </WorkspaceProvider>
    </div>
  );
}

export default App;
