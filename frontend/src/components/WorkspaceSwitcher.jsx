import { useState } from "react";
import axios from "axios";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";
import { Briefcase, User as UserIcon, Plus, Check } from "lucide-react";
import { toast } from "sonner";
import { useWorkspace } from "../contexts/WorkspaceContext";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export default function WorkspaceSwitcher({ onSwitched }) {
  const { workspaces, active, switchTo, refresh } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    type: "business",
    tax_id: "",
    description: "",
  });
  const [saving, setSaving] = useState(false);

  const handleSwitch = async (id) => {
    if (id === active?.id) {
      setOpen(false);
      return;
    }
    try {
      await switchTo(id);
      toast.success("Workspace cambiado");
      setOpen(false);
      onSwitched?.();
    } catch (err) {
      toast.error("Error al cambiar workspace");
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      await axios.post(`${API}/workspaces`, form, { withCredentials: true });
      toast.success("Workspace creado");
      setForm({ name: "", type: "business", tax_id: "", description: "" });
      setCreateOpen(false);
      await refresh();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Error al crear workspace");
    } finally {
      setSaving(false);
    }
  };

  const isBusiness = active?.type === "business";
  const Icon = isBusiness ? Briefcase : UserIcon;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="gap-2"
          data-testid="workspace-switcher-button"
        >
          <Icon className="w-4 h-4" />
          <span className="max-w-[140px] truncate">
            {active?.name || "Workspace"}
          </span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cambiar de workspace</DialogTitle>
        </DialogHeader>

        <div className="space-y-2 mt-4">
          {workspaces.map((ws) => {
            const WsIcon = ws.type === "business" ? Briefcase : UserIcon;
            return (
              <button
                key={ws.id}
                type="button"
                onClick={() => handleSwitch(ws.id)}
                className={`w-full flex items-center justify-between p-3 rounded-lg border transition-colors ${
                  ws.id === active?.id
                    ? "border-teal-600 bg-teal-50"
                    : "border-gray-200 hover:bg-gray-50"
                }`}
                data-testid={`workspace-option-${ws.id}`}
              >
                <div className="flex items-center gap-3">
                  <WsIcon className="w-5 h-5 text-gray-600" />
                  <div className="text-left">
                    <div className="font-medium text-gray-900">{ws.name}</div>
                    <div className="text-xs text-gray-500 capitalize">
                      {ws.type === "business" ? "Empresa" : "Persona natural"}
                      {ws.tax_id ? ` · RUC ${ws.tax_id}` : ""}
                    </div>
                  </div>
                </div>
                {ws.id === active?.id && (
                  <Check className="w-5 h-5 text-teal-600" />
                )}
              </button>
            );
          })}
        </div>

        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button
              variant="outline"
              className="w-full gap-2 mt-4"
              data-testid="new-workspace-button"
            >
              <Plus className="w-4 h-4" />
              Nuevo workspace
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Crear workspace</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-3 mt-2">
              <div>
                <Label>Nombre *</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Mi empresa, Freelance, ..."
                  required
                />
              </div>
              <div>
                <Label>Tipo *</Label>
                <Select
                  value={form.type}
                  onValueChange={(v) => setForm({ ...form, type: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="personal">Persona natural</SelectItem>
                    <SelectItem value="business">Empresa</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {form.type === "business" && (
                <div>
                  <Label>RUC / Tax ID</Label>
                  <Input
                    value={form.tax_id}
                    onChange={(e) => setForm({ ...form, tax_id: e.target.value })}
                    placeholder="Opcional"
                  />
                </div>
              )}
              <div>
                <Label>Descripción</Label>
                <Input
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Opcional"
                />
              </div>
              <Button
                type="submit"
                disabled={saving || !form.name.trim()}
                className="w-full bg-teal-600 hover:bg-teal-700"
              >
                {saving ? "Creando..." : "Crear workspace"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}
