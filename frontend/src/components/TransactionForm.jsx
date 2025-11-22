import { useState, useEffect } from "react";
import axios from "axios";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Textarea } from "./ui/textarea";
import { Card } from "./ui/card";
import { X } from "lucide-react";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const CATEGORIES = [
  "Comida",
  "Salud",
  "Movilidad",
  "Entretenimiento",
  "Educación",
  "Personalizada",
  "Sin categoría"
];

export default function TransactionForm({ transaction, onClose, onSaved }) {
  const [formData, setFormData] = useState({
    type: "expense",
    amount: "",
    currency: "PEN",
    category: "Comida",
    custom_category: "",
    description: "",
    date: new Date().toISOString().split("T")[0]
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (transaction) {
      setFormData({
        type: transaction.type,
        amount: transaction.amount.toString(),
        currency: transaction.currency,
        category: transaction.category,
        custom_category: transaction.custom_category || "",
        description: transaction.description || "",
        date: transaction.date
      });
    }
  }, [transaction]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const data = {
        ...formData,
        amount: parseFloat(formData.amount)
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
          <Label>Categoría *</Label>
          <Select
            value={formData.category}
            onValueChange={(value) => setFormData({ ...formData, category: value })}
          >
            <SelectTrigger data-testid="category-select">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CATEGORIES.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {formData.category === "Personalizada" && (
          <div>
            <Label>Categoría Personalizada</Label>
            <Input
              value={formData.custom_category}
              onChange={(e) => setFormData({ ...formData, custom_category: e.target.value })}
              placeholder="Ingresa tu categoría"
              data-testid="custom-category-input"
            />
          </div>
        )}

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