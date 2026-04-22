import { useEffect, useState } from "react";
import axios from "axios";
import { Card } from "./ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { TrendingUp, TrendingDown, Wallet } from "lucide-react";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const COLORS = [
  "#14b8a6", // teal
  "#3b82f6", // blue
  "#f59e0b", // amber
  "#ec4899", // pink
  "#8b5cf6", // purple
  "#10b981", // emerald
  "#f97316", // orange
];

export default function Analytics({ filters, workspaceId }) {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSummary();
  }, [filters, workspaceId]);

  const fetchSummary = async () => {
    try {
      const params = {};
      if (filters.currency && filters.currency !== "all") params.currency = filters.currency;
      if (filters.category && filters.category !== "all") params.category = filters.category;
      if (filters.activity_id && filters.activity_id !== "all") params.activity_id = filters.activity_id;
      if (filters.start_date) params.start_date = filters.start_date;
      if (filters.end_date) params.end_date = filters.end_date;

      const response = await axios.get(`${API}/analytics/summary`, {
        params,
        withCredentials: true
      });
      setSummary(response.data);
    } catch (err) {
      console.error("Error fetching summary:", err);
    } finally {
      setLoading(false);
    }
  };

  if (loading || !summary) {
    return (
      <Card className="p-8 text-center bg-white">
        <p className="text-gray-500">Cargando análisis...</p>
      </Card>
    );
  }

  const categoryData = summary.by_category.map((item, idx) => ({
    ...item,
    displayName: `${item.category} (${item.currency})`,
    total: item.expense,
    fill: COLORS[idx % COLORS.length]
  }));

  const dateData = summary.by_date.map((item) => ({
    ...item,
    displayName: item.date,
    balance: item.income - item.expense
  }));

  const activityData = (summary.by_activity || []).map((item, idx) => ({
    ...item,
    displayName: `${item.activity_name || "—"} (${item.currency})`,
    fill: COLORS[idx % COLORS.length],
  }));

  const consolidated = summary.consolidated;

  return (
    <div className="space-y-6" data-testid="analytics-section">
      {consolidated && (
        <Card className="p-6 bg-white shadow-lg border-2 border-teal-200" data-testid="summary-consolidated">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">
              Balance consolidado (en PEN)
            </h3>
            <span className="text-xs text-gray-500">
              TC 1 USD = {consolidated.exchange_rate_pen_per_usd?.toFixed(2)} PEN
            </span>
          </div>
          <div className="grid grid-cols-3 gap-4 text-center">
            <div>
              <div className="text-xs text-gray-500">Ingresos</div>
              <div className="text-lg font-semibold text-green-600">
                PEN {consolidated.income.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-xs text-gray-500">Gastos</div>
              <div className="text-lg font-semibold text-red-600">
                PEN {consolidated.expense.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-xs text-gray-500">Balance</div>
              <div className={`text-xl font-bold ${consolidated.balance >= 0 ? "text-green-600" : "text-red-600"}`}>
                PEN {consolidated.balance.toFixed(2)}
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* PEN Summary */}
        <Card className="p-6 bg-white shadow-lg border-2 border-gray-200" data-testid="summary-pen">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Soles (PEN)</h3>
            <Wallet className="w-6 h-6 text-teal-600" />
          </div>
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Ingresos</span>
              <span className="text-lg font-semibold text-green-600">
                +PEN {summary.totals.PEN.income.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Gastos</span>
              <span className="text-lg font-semibold text-red-600">
                -PEN {summary.totals.PEN.expense.toFixed(2)}
              </span>
            </div>
            <div className="border-t pt-3 mt-3">
              <div className="flex justify-between items-center">
                <span className="text-sm font-medium text-gray-900">Balance</span>
                <span className={`text-xl font-bold ${
                  summary.totals.PEN.balance >= 0 ? "text-green-600" : "text-red-600"
                }`}>
                  {summary.totals.PEN.balance >= 0 ? "+" : ""}PEN {summary.totals.PEN.balance.toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </Card>

        {/* USD Summary */}
        <Card className="p-6 bg-white shadow-lg border-2 border-gray-200" data-testid="summary-usd">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Dólares (USD)</h3>
            <Wallet className="w-6 h-6 text-blue-600" />
          </div>
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Ingresos</span>
              <span className="text-lg font-semibold text-green-600">
                +USD {summary.totals.USD.income.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Gastos</span>
              <span className="text-lg font-semibold text-red-600">
                -USD {summary.totals.USD.expense.toFixed(2)}
              </span>
            </div>
            <div className="border-t pt-3 mt-3">
              <div className="flex justify-between items-center">
                <span className="text-sm font-medium text-gray-900">Balance</span>
                <span className={`text-xl font-bold ${
                  summary.totals.USD.balance >= 0 ? "text-green-600" : "text-red-600"
                }`}>
                  {summary.totals.USD.balance >= 0 ? "+" : ""}USD {summary.totals.USD.balance.toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Charts */}
      <Card className="p-6 bg-white shadow-lg" data-testid="charts-section">
        <Tabs defaultValue="category" className="w-full">
          <TabsList className={`grid w-full ${activityData.length ? "grid-cols-3" : "grid-cols-2"}`}>
            <TabsTrigger value="category" data-testid="tab-category">Por Categoría</TabsTrigger>
            <TabsTrigger value="timeline" data-testid="tab-timeline">Línea de Tiempo</TabsTrigger>
            {activityData.length > 0 && (
              <TabsTrigger value="activity" data-testid="tab-activity">Por Actividad</TabsTrigger>
            )}
          </TabsList>

          <TabsContent value="category" className="mt-6">
            {categoryData.length > 0 ? (
              <div className="space-y-6">
                <div>
                  <h4 className="text-lg font-semibold mb-4">Gastos por Categoría</h4>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={categoryData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="displayName" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="expense" radius={[8, 8, 0, 0]}>
                        {categoryData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div>
                  <h4 className="text-lg font-semibold mb-4">Distribución de Gastos</h4>
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie
                        data={categoryData}
                        dataKey="expense"
                        nameKey="displayName"
                        cx="50%"
                        cy="50%"
                        outerRadius={100}
                        label
                      >
                        {categoryData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.fill} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : (
              <p className="text-center text-gray-500 py-8">No hay datos de categorías</p>
            )}
          </TabsContent>

          <TabsContent value="activity" className="mt-6">
            {activityData.length > 0 ? (
              <div>
                <h4 className="text-lg font-semibold mb-4">Gastos e ingresos por actividad</h4>
                <ResponsiveContainer width="100%" height={340}>
                  <BarChart data={activityData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="displayName" tick={{ fontSize: 11 }} interval={0} angle={-15} textAnchor="end" height={70} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="income" fill="#10b981" name="Ingresos" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="expense" fill="#ef4444" name="Gastos" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-center text-gray-500 py-8">No hay datos por actividad</p>
            )}
          </TabsContent>

          <TabsContent value="timeline" className="mt-6">
            {dateData.length > 0 ? (
              <div>
                <h4 className="text-lg font-semibold mb-4">Ingresos vs Gastos en el Tiempo</h4>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={dateData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="income"
                      stroke="#10b981"
                      strokeWidth={2}
                      name="Ingresos"
                    />
                    <Line
                      type="monotone"
                      dataKey="expense"
                      stroke="#ef4444"
                      strokeWidth={2}
                      name="Gastos"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-center text-gray-500 py-8">No hay datos de línea de tiempo</p>
            )}
          </TabsContent>
        </Tabs>
      </Card>
    </div>
  );
}