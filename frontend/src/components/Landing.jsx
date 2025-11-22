import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import axios from "axios";
import { Button } from "./ui/button";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;
const REDIRECT_URL = `${window.location.origin}/dashboard`;

export default function Landing() {
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const response = await axios.get(`${API}/auth/me`, { withCredentials: true });
        if (response.data) {
          navigate("/dashboard");
          return;
        }
      } catch (err) {
        // Not authenticated
      }
      setLoading(false);
    };

    // Check for session_id in URL fragment
    const fragment = window.location.hash;
    if (fragment.includes("session_id=")) {
      const sessionId = fragment.split("session_id=")[1].split("&")[0];
      processSession(sessionId);
    } else {
      checkAuth();
    }
  }, [navigate]);

  const processSession = async (sessionId) => {
    try {
      const response = await axios.post(
        `${API}/auth/session`,
        { session_id: sessionId },
        { withCredentials: true }
      );

      if (response.data) {
        window.history.replaceState({}, document.title, "/dashboard");
        navigate("/dashboard");
        toast.success("¡Bienvenido!");
      }
    } catch (err) {
      console.error("Auth error:", err);
      toast.error("Error al iniciar sesión");
      setLoading(false);
    }
  };

  const handleLogin = () => {
    const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(REDIRECT_URL)}`;
    window.location.href = authUrl;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-teal-50 via-blue-50 to-cyan-50">
        <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 via-blue-50 to-cyan-50 flex items-center justify-center px-4">
      <div className="max-w-4xl w-full">
        <div className="text-center space-y-8">
          <div className="space-y-4">
            <h1 
              className="text-4xl sm:text-5xl lg:text-6xl font-bold text-gray-900"
              data-testid="landing-title"
            >
              Control de Gastos
            </h1>
            <p 
              className="text-base sm:text-lg text-gray-600 max-w-2xl mx-auto"
              data-testid="landing-subtitle"
            >
              Administra tus ingresos y gastos diarios en soles y dólares. Visualiza tu flujo de caja con gráficos intuitivos.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Button
              onClick={handleLogin}
              size="lg"
              className="bg-teal-600 hover:bg-teal-700 text-white px-8 py-6 text-lg rounded-full shadow-lg hover:shadow-xl transition-all duration-300 hover:scale-105"
              data-testid="login-button"
            >
              Iniciar Sesión con Google
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-16">
            <div className="bg-white/60 backdrop-blur-sm p-6 rounded-2xl shadow-sm border border-gray-200" data-testid="feature-card-1">
              <div className="text-3xl mb-3">📊</div>
              <h3 className="font-semibold text-lg mb-2">Gráficos Intuitivos</h3>
              <p className="text-sm text-gray-600">Visualiza tus gastos e ingresos con gráficos claros</p>
            </div>
            
            <div className="bg-white/60 backdrop-blur-sm p-6 rounded-2xl shadow-sm border border-gray-200" data-testid="feature-card-2">
              <div className="text-3xl mb-3">💰</div>
              <h3 className="font-semibold text-lg mb-2">Multi-Moneda</h3>
              <p className="text-sm text-gray-600">Gestiona tus finanzas en soles y dólares</p>
            </div>
            
            <div className="bg-white/60 backdrop-blur-sm p-6 rounded-2xl shadow-sm border border-gray-200" data-testid="feature-card-3">
              <div className="text-3xl mb-3">📅</div>
              <h3 className="font-semibold text-lg mb-2">Resúmenes Detallados</h3>
              <p className="text-sm text-gray-600">Reportes diarios, semanales y mensuales</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}