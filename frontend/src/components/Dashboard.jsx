import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Button } from "./ui/button";
import {
  Loader2, LogOut, Plus, Settings, Briefcase, Target, Download, FolderKanban,
} from "lucide-react";
import { toast } from "sonner";
import TransactionForm from "./TransactionForm";
import TransactionList from "./TransactionList";
import Analytics from "./Analytics";
import FilterBar from "./FilterBar";
import CategoryManager from "./CategoryManager";
import ActivityManager from "./ActivityManager";
import BudgetManager from "./BudgetManager";
import WorkspaceSwitcher from "./WorkspaceSwitcher";
import ThemeToggle from "./ThemeToggle";
import { useWorkspace } from "../contexts/WorkspaceContext";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function Dashboard({ user: userProp, setUser: setUserProp }) {
  const navigate = useNavigate();
  const { active: workspace, refresh: refreshWorkspaces } = useWorkspace();
  const [user, setUser] = useState(userProp || null);
  const [loading, setLoading] = useState(!userProp);
  const [showForm, setShowForm] = useState(false);
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [showActivityManager, setShowActivityManager] = useState(false);
  const [showBudgetManager, setShowBudgetManager] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [activities, setActivities] = useState([]);
  const [filters, setFilters] = useState({
    type: "all",
    currency: "all",
    category: "all",
    activity_id: "all",
    start_date: "",
    end_date: "",
  });

  useEffect(() => {
    checkAuth();
  }, []);

  useEffect(() => {
    if (user && workspace) {
      fetchTransactions();
      fetchActivities();
    }
  }, [user, filters, workspace?.id]);

  const checkAuth = async () => {
    try {
      const res = await axios.get(`${API}/auth/me`, {
        withCredentials: true,
        validateStatus: (s) => (s >= 200 && s < 300) || s === 401,
      });
      if (res.status === 401) {
        navigate("/");
        return;
      }
      setUser(res.data);
      setUserProp?.(res.data);
    } catch (err) {
      navigate("/");
    } finally {
      setLoading(false);
    }
  };

  const fetchTransactions = async () => {
    try {
      const params = {};
      if (filters.type !== "all") params.type = filters.type;
      if (filters.currency !== "all") params.currency = filters.currency;
      if (filters.category !== "all") params.category = filters.category;
      if (filters.activity_id && filters.activity_id !== "all")
        params.activity_id = filters.activity_id;
      if (filters.start_date) params.start_date = filters.start_date;
      if (filters.end_date) params.end_date = filters.end_date;

      const res = await axios.get(`${API}/transactions`, {
        params,
        withCredentials: true,
      });
      setTransactions(res.data);
    } catch (err) {
      toast.error("Error al cargar transacciones");
    }
  };

  const fetchActivities = async () => {
    if (workspace?.type !== "business") {
      setActivities([]);
      return;
    }
    try {
      const res = await axios.get(`${API}/activities`, { withCredentials: true });
      setActivities(res.data);
    } catch (err) {
      /* silent */
    }
  };

  const handleLogout = async () => {
    try {
      await axios.post(`${API}/auth/logout`, {}, { withCredentials: true });
      navigate("/");
      toast.success("Sesión cerrada");
    } catch (err) {
      /* silent */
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
      toast.error("Error al eliminar");
    }
  };

  const handleExportCsv = async () => {
    try {
      const params = new URLSearchParams();
      if (filters.type !== "all") params.append("type", filters.type);
      if (filters.currency !== "all") params.append("currency", filters.currency);
      if (filters.category !== "all") params.append("category", filters.category);
      if (filters.activity_id && filters.activity_id !== "all")
        params.append("activity_id", filters.activity_id);
      if (filters.start_date) params.append("start_date", filters.start_date);
      if (filters.end_date) params.append("end_date", filters.end_date);

      const res = await axios.get(`${API}/transactions/export?${params.toString()}`, {
        withCredentials: true,
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement("a");
      a.href = url;
      a.download = `transactions_${workspace?.name?.replace(/\s+/g, "_") || "export"}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error("Error al exportar CSV");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
      </div>
    );
  }

  const isBusiness = workspace?.type === "business";

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-gray-50 to-zinc-50 dark:from-slate-900 dark:via-gray-900 dark:to-zinc-900">
      <header className="bg-white/80 dark:bg-gray-900/80 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-teal-600 flex items-center justify-center text-white font-semibold">
              {user?.name?.charAt(0) || "U"}
            </div>
            <div>
              <h2 className="font-semibold text-gray-900 dark:text-gray-100" data-testid="user-name">
                {user?.name}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">{user?.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <WorkspaceSwitcher onSwitched={() => { refreshWorkspaces(); fetchTransactions(); fetchActivities(); }} />
            {isBusiness && (
              <Button
                onClick={() => setShowActivityManager(true)}
                variant="outline"
                size="sm"
                className="gap-2"
                data-testid="manage-activities-button"
              >
                <FolderKanban className="w-4 h-4" />
                Actividades
              </Button>
            )}
            <Button
              onClick={() => setShowBudgetManager(true)}
              variant="outline"
              size="sm"
              className="gap-2"
              data-testid="manage-budgets-button"
            >
              <Target className="w-4 h-4" />
              Presupuestos
            </Button>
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
              onClick={handleExportCsv}
              variant="outline"
              size="sm"
              className="gap-2"
              data-testid="export-csv-button"
            >
              <Download className="w-4 h-4" />
              CSV
            </Button>
            <ThemeToggle />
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

      <main className="max-w-7xl mx-auto px-4 py-8 space-y-8">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 dark:text-gray-100" data-testid="dashboard-title">
              {isBusiness ? "Finanzas de la empresa" : "Control de Gastos"}
            </h1>
            {workspace && (
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 flex items-center gap-2">
                {isBusiness && <Briefcase className="w-4 h-4" />}
                {workspace.name}
                {workspace.tax_id ? ` · RUC ${workspace.tax_id}` : ""}
                {" · TC 1 USD = "}
                {workspace.exchange_rate_pen_per_usd?.toFixed(2)} PEN
              </p>
            )}
          </div>
          <Button
            onClick={() => { setEditingTransaction(null); setShowForm(true); }}
            className="bg-teal-600 hover:bg-teal-700 text-white gap-2 rounded-full px-6 shadow-lg hover:shadow-xl transition-all duration-300"
            data-testid="add-transaction-button"
          >
            <Plus className="w-5 h-5" />
            Nueva Transacción
          </Button>
        </div>

        {showForm && (
          <TransactionForm
            transaction={editingTransaction}
            activities={activities}
            isBusiness={isBusiness}
            onClose={() => { setShowForm(false); setEditingTransaction(null); }}
            onSaved={handleTransactionSaved}
          />
        )}

        {showCategoryManager && (
          <CategoryManager onClose={() => setShowCategoryManager(false)} />
        )}

        {showActivityManager && (
          <ActivityManager
            onClose={() => { setShowActivityManager(false); fetchActivities(); }}
          />
        )}

        {showBudgetManager && (
          <BudgetManager
            onClose={() => setShowBudgetManager(false)}
          />
        )}

        <Analytics filters={filters} workspaceId={workspace?.id} />

        <FilterBar
          filters={filters}
          onFilterChange={setFilters}
          activities={activities}
          isBusiness={isBusiness}
          workspaceId={workspace?.id}
        />

        <TransactionList
          transactions={transactions}
          activities={activities}
          onEdit={handleEdit}
          onDelete={handleDelete}
        />
      </main>
    </div>
  );
}
