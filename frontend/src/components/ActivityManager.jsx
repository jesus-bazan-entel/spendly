import { useEffect, useState } from "react";
import axios from "axios";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import { Card } from "./ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./ui/tabs";
import { X, Plus, Trash2, Pencil, Briefcase, Rocket, FileBadge2 } from "lucide-react";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const TYPE_META = {
  project: { label: "Proyecto", icon: Briefcase, color: "bg-blue-100 text-blue-700" },
  venture: { label: "Emprendimiento", icon: Rocket, color: "bg-purple-100 text-purple-700" },
  consultancy: { label: "Consultoría", icon: FileBadge2, color: "bg-amber-100 text-amber-700" },
};

const STATUS_LABEL = {
  active: "Activa",
  completed: "Completada",
  paused: "Pausada",
  cancelled: "Cancelada",
};

const emptyForm = {
  name: "",
  type: "project",
  client: "",
  description: "",
  status: "active",
  start_date: "",
  end_date: "",
  budget_amount: "",
  budget_currency: "PEN",
};

export default function ActivityManager({ onClose }) {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState("all");

  useEffect(() => { fetch(); }, []);

  const fetch = async () => {
    try {
      const res = await axios.get(`${API}/activities`, { withCredentials: true });
      setItems(res.data);
    } catch (err) {
      toast.error("Error al cargar actividades");
    }
  };

  const startEdit = (a) => {
    setEditingId(a.id);
    setForm({
      name: a.name || "",
      type: a.type || "project",
      client: a.client || "",
      description: a.description || "",
      status: a.status || "active",
      start_date: a.start_date || "",
      end_date: a.end_date || "",
      budget_amount: a.budget_amount ?? "",
      budget_currency: a.budget_currency || "PEN",
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    const payload = {
      ...form,
      name: form.name.trim(),
      client: form.client.trim() || null,
      description: form.description.trim() || null,
      start_date: form.start_date || null,
      end_date: form.end_date || null,
      budget_amount: form.budget_amount ? parseFloat(form.budget_amount) : null,
      budget_currency: form.budget_amount ? form.budget_currency : null,
    };
    try {
      if (editingId) {
        // update without type (type immutable after creation)
        const { type: _t, ...rest } = payload;
        await axios.put(`${API}/activities/${editingId}`, rest, { withCredentials: true });
        toast.success("Actividad actualizada");
      } else {
        await axios.post(`${API}/activities`, payload, { withCredentials: true });
        toast.success("Actividad creada");
      }
      resetForm();
      fetch();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Error al guardar");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("¿Eliminar esta actividad? Las transacciones se desvincularán.")) return;
    try {
      await axios.delete(`${API}/activities/${id}`, { withCredentials: true });
      toast.success("Actividad eliminada");
      fetch();
    } catch (err) {
      toast.error("Error al eliminar");
    }
  };

  const filtered = tab === "all" ? items : items.filter((a) => a.type === tab);

  return (
    <Card className="p-6 bg-white dark:bg-gray-900 shadow-xl border-2 border-gray-200 dark:border-gray-800 relative" data-testid="activity-manager">
      <button onClick={onClose} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600">
        <X className="w-5 h-5" />
      </button>
      <h2 className="text-2xl font-bold mb-6 text-gray-900 dark:text-gray-100">
        Proyectos, emprendimientos y consultorías
      </h2>

      <form onSubmit={handleSubmit} className="space-y-3 mb-8 p-4 rounded-lg border border-gray-200 dark:border-gray-800">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <Label>Nombre *</Label>
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
              data-testid="activity-name-input"
            />
          </div>
          <div>
            <Label>Tipo *</Label>
            <Select
              value={form.type}
              onValueChange={(v) => setForm({ ...form, type: v })}
              disabled={!!editingId}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="project">Proyecto</SelectItem>
                <SelectItem value="venture">Emprendimiento</SelectItem>
                <SelectItem value="consultancy">Consultoría profesional</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Cliente / Marca</Label>
            <Input
              value={form.client}
              onChange={(e) => setForm({ ...form, client: e.target.value })}
              placeholder="Opcional"
            />
          </div>
          <div>
            <Label>Estado</Label>
            <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Activa</SelectItem>
                <SelectItem value="paused">Pausada</SelectItem>
                <SelectItem value="completed">Completada</SelectItem>
                <SelectItem value="cancelled">Cancelada</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Inicio</Label>
            <Input type="date" value={form.start_date}
              onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
          </div>
          <div>
            <Label>Fin (estimado)</Label>
            <Input type="date" value={form.end_date}
              onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
          </div>
          <div>
            <Label>Presupuesto objetivo</Label>
            <Input type="number" step="0.01" min="0"
              value={form.budget_amount}
              onChange={(e) => setForm({ ...form, budget_amount: e.target.value })}
              placeholder="Opcional" />
          </div>
          <div>
            <Label>Moneda del presupuesto</Label>
            <Select
              value={form.budget_currency}
              onValueChange={(v) => setForm({ ...form, budget_currency: v })}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="PEN">Soles (PEN)</SelectItem>
                <SelectItem value="USD">Dólares (USD)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div>
          <Label>Descripción</Label>
          <Textarea
            rows={2}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </div>
        <div className="flex gap-2">
          <Button type="submit" disabled={saving || !form.name.trim()}
            className="bg-teal-600 hover:bg-teal-700">
            {editingId ? "Guardar cambios" : (<><Plus className="w-4 h-4 mr-1" />Crear actividad</>)}
          </Button>
          {editingId && (
            <Button type="button" variant="outline" onClick={resetForm}>Cancelar</Button>
          )}
        </div>
      </form>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="grid grid-cols-4">
          <TabsTrigger value="all">Todas</TabsTrigger>
          <TabsTrigger value="project">Proyectos</TabsTrigger>
          <TabsTrigger value="venture">Emprendimientos</TabsTrigger>
          <TabsTrigger value="consultancy">Consultorías</TabsTrigger>
        </TabsList>
        <TabsContent value={tab} className="mt-4">
          {filtered.length === 0 ? (
            <p className="text-center text-gray-500 py-6">Aún no hay registros</p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {filtered.map((a) => {
                const meta = TYPE_META[a.type] || TYPE_META.project;
                const Icon = meta.icon;
                return (
                  <div key={a.id}
                    className="flex items-center justify-between p-3 rounded-lg border border-gray-200 dark:border-gray-800"
                    data-testid={`activity-item-${a.id}`}>
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`p-2 rounded ${meta.color}`}><Icon className="w-4 h-4" /></div>
                      <div className="min-w-0">
                        <div className="font-medium text-gray-900 dark:text-gray-100 truncate">{a.name}</div>
                        <div className="text-xs text-gray-500 truncate">
                          {meta.label}
                          {a.client ? ` · ${a.client}` : ""}
                          {a.budget_amount
                            ? ` · Presupuesto ${a.budget_currency} ${a.budget_amount.toFixed(2)}`
                            : ""}
                          {a.status !== "active" ? ` · ${STATUS_LABEL[a.status] || a.status}` : ""}
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button size="sm" variant="ghost" onClick={() => startEdit(a)}>
                        <Pencil className="w-4 h-4" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleDelete(a.id)}
                        className="text-red-600">
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Button onClick={onClose} variant="outline" className="w-full mt-6">Cerrar</Button>
    </Card>
  );
}
