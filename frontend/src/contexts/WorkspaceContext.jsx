import { createContext, useContext, useEffect, useState, useCallback } from "react";
import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const WorkspaceContext = createContext({
  workspaces: [],
  active: null,
  loading: true,
  refresh: async () => {},
  switchTo: async () => {},
});

export function WorkspaceProvider({ children, user }) {
  const [workspaces, setWorkspaces] = useState([]);
  const [active, setActive] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const [listRes, currentRes] = await Promise.all([
        axios.get(`${API}/workspaces`, { withCredentials: true }),
        axios.get(`${API}/workspaces/current`, { withCredentials: true }),
      ]);
      setWorkspaces(listRes.data || []);
      setActive(currentRes.data || null);
    } catch (err) {
      // silent — Dashboard will redirect if auth is gone
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) refresh();
  }, [user, refresh]);

  const switchTo = useCallback(async (workspaceId) => {
    const res = await axios.post(
      `${API}/workspaces/${workspaceId}/switch`,
      {},
      { withCredentials: true }
    );
    setActive(res.data);
    return res.data;
  }, []);

  return (
    <WorkspaceContext.Provider
      value={{ workspaces, active, loading, refresh, switchTo, setActive }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  return useContext(WorkspaceContext);
}
