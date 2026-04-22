import { useEffect, useState } from "react";
import axios from "axios";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Card } from "./ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { X, Plus, Trash2, Pencil, Target } from "lucide-react";
import { toast } from "sonner";
import { useWorkspace } from "../contexts/WorkspaceContext";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const emptyForm = { category: "", currency: "PEN", amount: "", period: "month" };

export default function BudgetManager({ onClose }) {
  const { active: workspace, refresh: refreshWorkspace } = useWorkspace();
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [rate, setRate] = useState(workspace?.exchange_rate_pen_per_usd ?? 3.75);
  const [savingRate, setSavingRate] = useState(false);

  useEffect(() => {
    setRate(workspace?.exchange_rate_pen_per_usd ?? 3.75);
  }, [workspace?.id, workspace?.exchange_rate_pen_per_usd]);

  useEffect(() => { fetchAll(); }, []);

  const fetchAll = async () => {
    try {
      const [bud, cats] = await Promise.all([
        axios.get(`${API}/budgets`, { withCredentials: true }),
        axios.get(`${API}/categories`, { withCredentials: true }),
      ]);
      setItems(bud.data);
      setCategories(cats.data);
      if (!form.category && cats.data.length > 0) {
        setForm((f) => ({ ...f, category: cats.data[0].name }));
      }
    } catch (err) {
      toast.error("Error al cargar presupuestos");
    }
  };

  const startEdit = (b) => {
    setEditingId(b.id);
    setForm({
      category: b.category,
      currency: b.currency,
      amount: String(b.amount),
      period: b.period,
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.category || !form.amount) return;
    setSaving(true);
    const payload = { ...form, amount: parseFloat(form.amount) };
    try {
      if (editingId) {
        await axios.put(`${API}/budgets/${editingId}`, payload, { withCredentials: true });
        toast.success("Presupuesto actualizado");
      } else {
        await axios.post(`${API}/budgets`, payload, { withCredentials: true });
        toast.success("Presupuesto creado");
      }
      resetForm();
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Error al guardar");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("¿Eliminar este presupuesto?")) return;
    try {
      await axios.delete(`${API}/budgets/${id}`, { withCredentials: true });
      toast.success("Presupuesto eliminado");
      fetchAll();
    } catch (err) {
      toast.error("Error al eliminar");
    }
  };

  const handleSaveRate = async () => {
    if (!workspace?.id) return;
    const value = parseFloat(rate);
    if (!value || value <= 0) {
      toast.error("Tipo de cambio inválido");
      return;
    }
    setSavingRate(true);
    try {
      await axios.put(
        `${API}/workspaces/${workspace.id}/exchange-rate`,
        { exchange_rate_pen_per_usd: value },
        { withCredentials: true }
      );
      toast.success("Tipo de cambio actualizado");
      refreshWorkspace();
    } catch (err) {
      toast.error("Error al actualizar");
    } finally {
      setSavingRate(false);
    }
  };

  return (
    <Card className="p-6 bg-white dark:bg-gray-900 shadow-xl border-2 border-gray-200 dark:border-gray-800 relative">
      <button onClick={onClose} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600">
        <X className="w-5 h-5" />
      </button>
      <h2 className="text-2xl font-bold mb-6 text-gray-900 dark:text-gray-100 flex items-center gap-2">
        <Target className="w-6 h-6 text-teal-600" />
        Presupuestos y tipo de cambio
      </h2>

      <div className="mb-6 p-4 rounded-lg border border-gray-200 dark:border-gray-800">
        <Label>Tipo de cambio del workspace (1 USD = X PEN)</Label>
        <div className="flex gap-2 mt-2">
          <Input
            type="number"
            step="0.0001"
            min="0"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
          />
          <Button onClick={handleSaveRate} disabled={savingRate}
            className="bg-teal-600 hover:bg-teal-700 whitespace-nowrap">
            {savingRate ? "Guardando..." : "Guardar"}
          </Button>
        </div>
        <p className="text-xs text-gray-500 mt-1">
          Se usa para consolidar totales y mostrar un balance único en PEN.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mb-6 p-4 rounded-lg border border-gray-200 dark:border-gray-800 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2">
            <Label>Categoría</Label>
            <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
              <SelectTrigger><SelectValue placeholder="Selecciona" /></SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Moneda</Label>
            <Select value={form.currency} onValueChange={(v) => setForm({ ...form, currency: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="PEN">PEN</SelectItem>
                <SelectItem value="USD">USD</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Período</Label>
            <Select value={form.period} onValueChange={(v) => setForm({ ...form, period: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="month">Mensual</SelectItem>
                <SelectItem value="week">Semanal</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div>
          <Label>Monto</Label>
          <Input
            type="number"
            step="0.01"
            min="0"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
            required
          />
        </div>
        <div className="flex gap-2">
          <Button type="submit" disabled={saving} className="bg-teal-600 hover:bg-teal-700">
            {editingId ? "Guardar" : (<><Plus className="w-4 h-4 mr-1" />Crear</>)}
          </Button>
          {editingId && <Button type="button" variant="outline" onClick={resetForm}>Cancelar</Button>}
        </div>
      </form>

      {items.length === 0 ? (
        <p className="text-center text-gray-500 py-6">Aún no hay presupuestos</p>
      ) : (
        <div className="space-y-2 max-h-80 overflow-y-auto">
          {items.map((b) => (
            <div key={b.id}
              className="flex items-center justify-between p-3 rounded-lg border border-gray-200 dark:border-gray-800">
              <div>
                <div className="font-medium text-gray-900 dark:text-gray-100">{b.category}</div>
                <div className="text-xs text-gray-500">
                  {b.currency} {b.amount.toFixed(2)} / {b.period === "month" ? "mes" : "semana"}
                </div>
              </div>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => startEdit(b)}>
                  <Pencil className="w-4 h-4" />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => handleDelete(b.id)} className="text-red-600">
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Button onClick={onClose} variant="outline" className="w-full mt-6">Cerrar</Button>
    </Card>
  );
}
