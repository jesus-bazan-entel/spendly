import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Pencil, Trash2 } from "lucide-react";

export default function TransactionList({ transactions, activities = [], onEdit, onDelete }) {
  const activityMap = Object.fromEntries((activities || []).map((a) => [a.id, a]));
  if (transactions.length === 0) {
    return (
      <Card className="p-8 text-center bg-white" data-testid="empty-transactions">
        <p className="text-gray-500">No hay transacciones para mostrar</p>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden bg-white shadow-lg" data-testid="transaction-list">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Fecha</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Tipo</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Categoría</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Descripción</th>
              <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase">Monto</th>
              <th className="px-4 py-3 text-center text-xs font-semibold text-gray-600 uppercase">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {transactions.map((transaction) => (
              <tr
                key={transaction.id}
                className="hover:bg-gray-50 transition-colors"
                data-testid={`transaction-row-${transaction.id}`}
              >
                <td className="px-4 py-3 text-sm text-gray-900">{transaction.date}</td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex px-2 py-1 text-xs font-medium rounded-full ${
                      transaction.type === "income"
                        ? "bg-green-100 text-green-700"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
                    {transaction.type === "income" ? "Ingreso" : "Gasto"}
                  </span>
                </td>
                <td className="px-4 py-3 text-sm text-gray-900">
                  {transaction.category === "Personalizada" && transaction.custom_category
                    ? transaction.custom_category
                    : transaction.category}
                </td>
                <td className="px-4 py-3 text-sm text-gray-600 max-w-xs truncate">
                  {transaction.activity_id && activityMap[transaction.activity_id] ? (
                    <span className="inline-flex items-center gap-1">
                      <span className="text-xs px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200">
                        {activityMap[transaction.activity_id].name}
                      </span>
                      <span className="text-gray-500">{transaction.description || ""}</span>
                    </span>
                  ) : (
                    transaction.description || "-"
                  )}
                </td>
                <td className="px-4 py-3 text-sm text-right font-semibold">
                  <span
                    className={transaction.type === "income" ? "text-green-600" : "text-red-600"}
                  >
                    {transaction.type === "income" ? "+" : "-"}
                    {transaction.currency} {transaction.amount.toFixed(2)}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-center gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onEdit(transaction)}
                      className="text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                      data-testid={`edit-button-${transaction.id}`}
                    >
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onDelete(transaction.id)}
                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                      data-testid={`delete-button-${transaction.id}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}