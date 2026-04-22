import { useEffect, useState } from "react";
import axios from "axios";
import { Card } from "./ui/card";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { X } from "lucide-react";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function FilterBar({ filters, onFilterChange, activities = [], isBusiness = false, workspaceId }) {
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    fetchCategories();
  }, [workspaceId]);

  const fetchCategories = async () => {
    try {
      const response = await axios.get(`${API}/categories`, { withCredentials: true });
      setCategories(response.data);
    } catch (err) {
      console.error("Error fetching categories:", err);
    }
  };
  const handleClear = () => {
    onFilterChange({
      type: "all",
      currency: "all",
      category: "all",
      activity_id: "all",
      start_date: "",
      end_date: "",
    });
  };

  const hasActiveFilters = Object.values(filters).some((value) => value !== "" && value !== "all");

  return (
    <Card className="p-6 bg-white shadow-lg" data-testid="filter-bar">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-900">Filtros</h3>
        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={handleClear}
            className="gap-2 text-gray-600"
            data-testid="clear-filters-button"
          >
            <X className="w-4 h-4" />
            Limpiar
          </Button>
        )}
      </div>

      <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${isBusiness ? "lg:grid-cols-6" : "lg:grid-cols-5"}`}>
        <div>
          <Label className="text-sm">Tipo</Label>
          <Select
            value={filters.type}
            onValueChange={(value) => onFilterChange({ ...filters, type: value })}
          >
            <SelectTrigger data-testid="filter-type">
              <SelectValue placeholder="Todos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="expense">Gastos</SelectItem>
              <SelectItem value="income">Ingresos</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="text-sm">Moneda</Label>
          <Select
            value={filters.currency}
            onValueChange={(value) => onFilterChange({ ...filters, currency: value })}
          >
            <SelectTrigger data-testid="filter-currency">
              <SelectValue placeholder="Todas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas</SelectItem>
              <SelectItem value="PEN">Soles (PEN)</SelectItem>
              <SelectItem value="USD">Dólares (USD)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="text-sm">Categoría</Label>
          <Select
            value={filters.category}
            onValueChange={(value) => onFilterChange({ ...filters, category: value })}
          >
            <SelectTrigger data-testid="filter-category">
              <SelectValue placeholder="Todas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas</SelectItem>
              {categories.map((cat) => (
                <SelectItem key={cat.id} value={cat.name}>
                  {cat.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isBusiness && (
          <div>
            <Label className="text-sm">Actividad</Label>
            <Select
              value={filters.activity_id || "all"}
              onValueChange={(value) => onFilterChange({ ...filters, activity_id: value })}
            >
              <SelectTrigger data-testid="filter-activity">
                <SelectValue placeholder="Todas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                {activities.map((a) => (
                  <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div>
          <Label className="text-sm">Desde</Label>
          <Input
            type="date"
            value={filters.start_date}
            onChange={(e) => onFilterChange({ ...filters, start_date: e.target.value })}
            data-testid="filter-start-date"
          />
        </div>

        <div>
          <Label className="text-sm">Hasta</Label>
          <Input
            type="date"
            value={filters.end_date}
            onChange={(e) => onFilterChange({ ...filters, end_date: e.target.value })}
            data-testid="filter-end-date"
          />
        </div>
      </div>
    </Card>
  );
}