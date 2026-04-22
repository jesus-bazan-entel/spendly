import { useState, useEffect } from "react";
import axios from "axios";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Textarea } from "./ui/textarea";
import { Card } from "./ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";
import { X, Plus } from "lucide-react";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function TransactionForm({ transaction, activities = [], isBusiness = false, onClose, onSaved }) {
  const [formData, setFormData] = useState({
    type: "expense",
    amount: "",
    currency: "PEN",
    category: "",
    description: "",
    date: new Date().toISOString().split("T")[0],
    activity_id: "",
  });
  const [loading, setLoading] = useState(false);
  const [categories, setCategories] = useState([]);
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");

  useEffect(() => {
    fetchCategories();
  }, []);

  useEffect(() => {
    if (transaction) {
      setFormData({
        type: transaction.type,
        amount: transaction.amount.toString(),
        currency: transaction.currency,
        category: transaction.category,
        description: transaction.description || "",
        date: transaction.date,
        activity_id: transaction.activity_id || "",
      });
    } else if (categories.length > 0) {
      setFormData(prev => ({ ...prev, category: categories[0].name }));
    }
  }, [transaction, categories]);

  const fetchCategories = async () => {
    try {
      const response = await axios.get(`${API}/categories`, { withCredentials: true });
      setCategories(response.data);
      if (response.data.length > 0 && !formData.category) {
        setFormData(prev => ({ ...prev, category: response.data[0].name }));
      }
    } catch (err) {
      console.error("Error fetching categories:", err);
    }
  };

  const handleCreateCategory = async () => {
    if (!newCategoryName.trim()) {
      toast.error("Ingresa un nombre para la categoría");
      return;
    }

    try {
      await axios.post(`${API}/categories`, { name: newCategoryName.trim() }, { withCredentials: true });
      toast.success("Categoría creada");
      setNewCategoryName("");
      setShowNewCategory(false);
      await fetchCategories();
    } catch (err) {
      console.error("Error creating category:", err);
      toast.error(err.response?.data?.detail || "Error al crear categoría");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const data = {
        ...formData,
        amount: parseFloat(formData.amount),
        activity_id: formData.activity_id || null,
      };

      if (transaction) {
        await axios.put(`${API}/transactions/${transaction.id}`, data, { withCredentials: true });
        toast.success("Transacción actualizada");
      } else {
        await axios.post(`${API}/transactions`, data, { withCredentials: true });
        toast.success("Transacción creada");
      }

      onSaved();
    } catch (err) {
      console.error("Error saving transaction:", err);
      toast.error("Error al guardar la transacción");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="p-6 bg-white shadow-xl border-2 border-gray-200 relative" data-testid="transaction-form">
      <button
        onClick={onClose}
        className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 transition-colors"
        data-testid="close-form-button"
      >
        <X className="w-5 h-5" />
      </button>

      <h2 className="text-2xl font-bold mb-6 text-gray-900">
        {transaction ? "Editar Transacción" : "Nueva Transacción"}
      </h2>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label>Tipo *</Label>
            <Select
              value={formData.type}
              onValueChange={(value) => setFormData({ ...formData, type: value })}
            >
              <SelectTrigger data-testid="type-select">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="expense">Gasto</SelectItem>
                <SelectItem value="income">Ingreso</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Moneda *</Label>
            <Select
              value={formData.currency}
              onValueChange={(value) => setFormData({ ...formData, currency: value })}
            >
              <SelectTrigger data-testid="currency-select">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PEN">Soles (PEN)</SelectItem>
                <SelectItem value="USD">Dólares (USD)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div>
          <Label>Monto *</Label>
          <Input
            type="number"
            step="0.01"
            min="0"
            value={formData.amount}
            onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
            placeholder="0.00"
            required
            data-testid="amount-input"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <Label>Categoría *</Label>
            <Dialog open={showNewCategory} onOpenChange={setShowNewCategory}>
              <DialogTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="gap-1 text-teal-600 hover:text-teal-700 h-auto p-1"
                  data-testid="add-category-button"
                >
                  <Plus className="w-4 h-4" />
                  Nueva categoría
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Crear Nueva Categoría</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 mt-4">
                  <div>
                    <Label>Nombre de la categoría</Label>
                    <Input
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="Ej: Transporte, Ropa, etc."
                      data-testid="new-category-input"
                      onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), handleCreateCategory())}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      onClick={handleCreateCategory}
                      className="flex-1 bg-teal-600 hover:bg-teal-700"
                      data-testid="create-category-button"
                    >
                      Crear
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setShowNewCategory(false);
                        setNewCategoryName("");
                      }}
                    >
                      Cancelar
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
          <Select
            value={formData.category}
            onValueChange={(value) => setFormData({ ...formData, category: value })}
          >
            <SelectTrigger data-testid="category-select">
              <SelectValue placeholder="Selecciona una categoría" />
            </SelectTrigger>
            <SelectContent>
              {categories.map((cat) => (
                <SelectItem key={cat.id} value={cat.name}>
                  {cat.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label>Fecha *</Label>
          <Input
            type="date"
            value={formData.date}
            onChange={(e) => setFormData({ ...formData, date: e.target.value })}
            required
            data-testid="date-input"
          />
        </div>

        {isBusiness && (
          <div>
            <Label>Actividad (proyecto / emprendimiento / consultoría)</Label>
            <Select
              value={formData.activity_id || "__none__"}
              onValueChange={(v) => setFormData({
                ...formData,
                activity_id: v === "__none__" ? "" : v,
              })}
            >
              <SelectTrigger data-testid="activity-select">
                <SelectValue placeholder="Sin actividad" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Sin actividad</SelectItem>
                {activities.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                    {a.client ? ` · ${a.client}` : ""}
                    {" · "}
                    {a.type === "project" ? "Proyecto"
                      : a.type === "venture" ? "Emprendimiento"
                      : "Consultoría"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div>
          <Label>Descripción</Label>
          <Textarea
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            placeholder="Detalles adicionales..."
            rows={3}
            data-testid="description-input"
          />
        </div>

        <div className="flex gap-3 pt-4">
          <Button
            type="submit"
            disabled={loading}
            className="flex-1 bg-teal-600 hover:bg-teal-700 text-white"
            data-testid="save-transaction-button"
          >
            {loading ? "Guardando..." : transaction ? "Actualizar" : "Crear"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={loading}
            data-testid="cancel-button"
          >
            Cancelar
          </Button>
        </div>
      </form>
    </Card>
  );
}