import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Button } from "./ui/button";
import { Loader2, LogOut, Plus, Settings } from "lucide-react";
import { toast } from "sonner";
import TransactionForm from "./TransactionForm";
import TransactionList from "./TransactionList";
import Analytics from "./Analytics";
import FilterBar from "./FilterBar";
import CategoryManager from "./CategoryManager";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function Dashboard() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [filters, setFilters] = useState({
    type: "all",
    currency: "all",
    category: "all",
    start_date: "",
    end_date: ""
  });

  useEffect(() => {
    checkAuth();
  }, []);

  useEffect(() => {
    if (user) {
      fetchTransactions();
    }
  }, [user, filters]);

  const checkAuth = async () => {
    try {
      const response = await axios.get(`${API}/auth/me`, {
        withCredentials: true,
        validateStatus: (s) => (s >= 200 && s < 300) || s === 401,
      });
      if (response.status === 401) {
        navigate("/");
        return;
      }
      setUser(response.data);
    } catch (err) {
      navigate("/");
    } finally {
      setLoading(false);
    }
  };

  const fetchTransactions = async () => {
    try {
      const params = {};
      if (filters.type && filters.type !== "all") params.type = filters.type;
      if (filters.currency && filters.currency !== "all") params.currency = filters.currency;
      if (filters.category && filters.category !== "all") params.category = filters.category;
      if (filters.start_date) params.start_date = filters.start_date;
      if (filters.end_date) params.end_date = filters.end_date;

      const response = await axios.get(`${API}/transactions`, {
        params,
        withCredentials: true
      });
      setTransactions(response.data);
    } catch (err) {
      console.error("Error fetching transactions:", err);
      toast.error("Error al cargar transacciones");
    }
  };

  const handleLogout = async () => {
    try {
      await axios.post(`${API}/auth/logout`, {}, { withCredentials: true });
      navigate("/");
      toast.success("Sesión cerrada");
    } catch (err) {
      console.error("Logout error:", err);
    }
  };

  const handleTransactionSaved = () => {
    setShowForm(false);
    setEditingTransaction(null);
    fetchTransactions();
  };

  const handleEdit = (transaction) => {
    setEditingTransaction(transaction);
    setShowForm(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm("¿Estás seguro de eliminar esta transacción?")) return;

    try {
      await axios.delete(`${API}/transactions/${id}`, { withCredentials: true });
      toast.success("Transacción eliminada");
      fetchTransactions();
    } catch (err) {
      console.error("Delete error:", err);
      toast.error("Error al eliminar");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-gray-50 to-zinc-50">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-teal-600 flex items-center justify-center text-white font-semibold">
              {user?.name?.charAt(0) || "U"}
            </div>
            <div>
              <h2 className="font-semibold text-gray-900" data-testid="user-name">{user?.name}</h2>
              <p className="text-xs text-gray-500">{user?.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              onClick={() => setShowCategoryManager(true)}
              variant="outline"
              size="sm"
              className="gap-2"
              data-testid="manage-categories-button"
            >
              <Settings className="w-4 h-4" />
              Categorías
            </Button>
            <Button
              onClick={handleLogout}
              variant="outline"
              size="sm"
              className="gap-2"
              data-testid="logout-button"
            >
              <LogOut className="w-4 h-4" />
              Salir
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-8 space-y-8">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl sm:text-4xl font-bold text-gray-900" data-testid="dashboard-title">
            Control de Gastos
          </h1>
          <Button
            onClick={() => {
              setEditingTransaction(null);
              setShowForm(true);
            }}
            className="bg-teal-600 hover:bg-teal-700 text-white gap-2 rounded-full px-6 shadow-lg hover:shadow-xl transition-all duration-300"
            data-testid="add-transaction-button"
          >
            <Plus className="w-5 h-5" />
            Nueva Transacción
          </Button>
        </div>

        {/* Transaction Form */}
        {showForm && (
          <TransactionForm
            transaction={editingTransaction}
            onClose={() => {
              setShowForm(false);
              setEditingTransaction(null);
            }}
            onSaved={handleTransactionSaved}
          />
        )}

        {/* Category Manager */}
        {showCategoryManager && (
          <CategoryManager
            onClose={() => setShowCategoryManager(false)}
          />
        )}

        {/* Analytics */}
        <Analytics filters={filters} />

        {/* Filters */}
        <FilterBar filters={filters} onFilterChange={setFilters} />

        {/* Transactions List */}
        <TransactionList
          transactions={transactions}
          onEdit={handleEdit}
          onDelete={handleDelete}
        />
      </main>
    </div>
  );
}