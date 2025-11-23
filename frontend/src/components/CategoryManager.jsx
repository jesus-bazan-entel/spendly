import { useEffect, useState } from "react";
import axios from "axios";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Card } from "./ui/card";
import { X, Trash2, Plus, Pencil, Check, XCircle } from "lucide-react";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function CategoryManager({ onClose }) {
  const [categories, setCategories] = useState([]);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState("");

  useEffect(() => {
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    try {
      const response = await axios.get(`${API}/categories`, { withCredentials: true });
      setCategories(response.data);
    } catch (err) {
      console.error("Error fetching categories:", err);
      toast.error("Error al cargar categorías");
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;

    setLoading(true);
    try {
      await axios.post(`${API}/categories`, { name: newCategoryName.trim() }, { withCredentials: true });
      toast.success("Categoría creada");
      setNewCategoryName("");
      fetchCategories();
    } catch (err) {
      console.error("Error creating category:", err);
      toast.error(err.response?.data?.detail || "Error al crear categoría");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (categoryId, categoryName, isDefault) => {
    if (isDefault) {
      toast.error("No se pueden eliminar las categorías predeterminadas");
      return;
    }

    if (!window.confirm(`¿Eliminar la categoría "${categoryName}"?`)) return;

    try {
      await axios.delete(`${API}/categories/${categoryId}`, { withCredentials: true });
      toast.success("Categoría eliminada");
      fetchCategories();
    } catch (err) {
      console.error("Error deleting category:", err);
      toast.error(err.response?.data?.detail || "Error al eliminar");
    }
  };

  const handleStartEdit = (category) => {
    if (category.is_default) {
      toast.error("No se pueden editar las categorías predeterminadas");
      return;
    }
    setEditingId(category.id);
    setEditingName(category.name);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditingName("");
  };

  const handleSaveEdit = async (categoryId) => {
    if (!editingName.trim()) {
      toast.error("El nombre no puede estar vacío");
      return;
    }

    try {
      await axios.put(
        `${API}/categories/${categoryId}`,
        { name: editingName.trim() },
        { withCredentials: true }
      );
      toast.success("Categoría actualizada");
      setEditingId(null);
      setEditingName("");
      fetchCategories();
    } catch (err) {
      console.error("Error updating category:", err);
      toast.error(err.response?.data?.detail || "Error al actualizar");
    }
  };

  return (
    <Card className="p-6 bg-white shadow-xl border-2 border-gray-200 relative" data-testid="category-manager">
      <button
        onClick={onClose}
        className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 transition-colors"
        data-testid="close-category-manager"
      >
        <X className="w-5 h-5" />
      </button>

      <h2 className="text-2xl font-bold mb-6 text-gray-900">Gestionar Categorías</h2>

      {/* Create New Category */}
      <form onSubmit={handleCreate} className="mb-6">
        <Label>Crear Nueva Categoría</Label>
        <div className="flex gap-2 mt-2">
          <Input
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            placeholder="Nombre de la categoría"
            data-testid="new-category-name-input"
          />
          <Button
            type="submit"
            disabled={loading || !newCategoryName.trim()}
            className="bg-teal-600 hover:bg-teal-700 gap-2 whitespace-nowrap"
            data-testid="create-category-submit"
          >
            <Plus className="w-4 h-4" />
            Crear
          </Button>
        </div>
      </form>

      {/* Categories List */}
      <div className="space-y-2">
        <Label>Tus Categorías ({categories.length})</Label>
        <div className="max-h-96 overflow-y-auto space-y-2">
          {categories.map((category) => (
            <div
              key={category.id}
              className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200"
              data-testid={`category-item-${category.id}`}
            >
              {editingId === category.id ? (
                // Edit Mode
                <>
                  <Input
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    className="flex-1 mr-2"
                    data-testid={`edit-category-input-${category.id}`}
                    onKeyPress={(e) => e.key === 'Enter' && handleSaveEdit(category.id)}
                  />
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleSaveEdit(category.id)}
                      className="text-green-600 hover:text-green-700 hover:bg-green-50"
                      data-testid={`save-category-${category.id}`}
                    >
                      <Check className="w-4 h-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={handleCancelEdit}
                      className="text-gray-600 hover:text-gray-700 hover:bg-gray-100"
                      data-testid={`cancel-edit-${category.id}`}
                    >
                      <XCircle className="w-4 h-4" />
                    </Button>
                  </div>
                </>
              ) : (
                // View Mode
                <>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-gray-900">{category.name}</span>
                    {category.is_default && (
                      <span className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded-full">
                        Predeterminada
                      </span>
                    )}
                  </div>
                  {!category.is_default && (
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleStartEdit(category)}
                        className="text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                        data-testid={`edit-category-${category.id}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDelete(category.id, category.name, category.is_default)}
                        className="text-red-600 hover:text-red-700 hover:bg-red-50"
                        data-testid={`delete-category-${category.id}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-6">
        <Button
          onClick={onClose}
          variant="outline"
          className="w-full"
          data-testid="close-category-manager-button"
        >
          Cerrar
        </Button>
      </div>
    </Card>
  );
}