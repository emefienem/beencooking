import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Package, Plus, Archive, Tag, RefreshCw } from "lucide-react";
import { SlideOver } from "@/components/SlideOver";
import { useMerchant } from "@/context/AuthContext";
import api from "@/api/client";
import type { Product } from "@/types/index.types";

export default function ProductsPage() {
  const merchant = useMerchant();
  const queryClient = useQueryClient();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [priceDrawerFor, setPriceDrawerFor] = useState<Product | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const [priceType, setPriceType] = useState<"ONE_TIME" | "RECURRING">(
    "ONE_TIME",
  );
  const [priceAmount, setPriceAmount] = useState("");
  const [priceInterval, setPriceInterval] = useState("MONTHLY");

  const { data: products, isLoading } = useQuery<Product[]>({
    queryKey: ["products"],
    queryFn: () => api.getProducts().then((r) => r.data.data),
  });

  const createProductMutation = useMutation({
    mutationFn: () =>
      api.createProduct({ name, description: description || undefined }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      setDrawerOpen(false);
      setName("");
      setDescription("");
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (productId: string) => api.archiveProduct(productId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["products"] }),
  });

  const createPriceMutation = useMutation({
    mutationFn: () =>
      api.createPrice(priceDrawerFor!.id, {
        type: priceType,
        amount: parseFloat(priceAmount),
        currency: merchant.currency,
        interval: priceType === "RECURRING" ? priceInterval : undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      setPriceDrawerFor(null);
      setPriceAmount("");
    },
  });

  return (
    <div className="w-full">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Products
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            What you sell. Reuse these when creating payment links and
            subscriptions.
          </p>
        </div>
        <button
          onClick={() => setDrawerOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/92"
        >
          <Plus className="h-4 w-4" />
          Add product
        </button>
      </div>

      {isLoading ? (
        <div className="mt-8 flex justify-center py-16">
          <RefreshCw className="h-6 w-6 animate-spin text-secondary" />
        </div>
      ) : products?.length === 0 ? (
        <div className="mt-8 flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-surface py-16 text-center">
          <div className="grid h-12 w-12 place-items-center rounded-xl bg-muted text-muted-foreground">
            <Package className="h-6 w-6" />
          </div>
          <p className="text-sm font-medium text-foreground">No products yet</p>
          <p className="text-xs text-muted-foreground">
            Add a product to reuse its price across payment links and plans.
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {products?.map((product) => (
            <div
              key={product.id}
              className="rounded-2xl border border-border bg-card p-5"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-accent text-accent-foreground">
                    {product.imageUrl ? (
                      <img
                        src={product.imageUrl}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Package className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <p className="font-semibold text-foreground">
                      {product.name}
                    </p>
                    {product.description && (
                      <p className="text-xs text-muted-foreground">
                        {product.description}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => archiveMutation.mutate(product.id)}
                  className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-accent hover:text-foreground"
                >
                  <Archive className="h-3.5 w-3.5" />
                  Archive
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                {product.prices.map((price) => (
                  <span
                    key={price.id}
                    className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground"
                  >
                    <Tag className="h-3 w-3" />
                    {price.currency} {Number(price.amount).toFixed(2)}
                    {price.type === "RECURRING" &&
                      ` / ${price.interval?.toLowerCase()}`}
                  </span>
                ))}
                <button
                  onClick={() => setPriceDrawerFor(product)}
                  className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-2.5 py-1 text-xs font-medium text-muted-foreground transition hover:border-secondary/50 hover:text-secondary"
                >
                  <Plus className="h-3 w-3" />
                  Add price
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create product */}
      <SlideOver
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Add product"
        subtitle="Give it a name — you'll attach pricing next"
        icon={Package}
        footer={
          <button
            onClick={() => createProductMutation.mutate()}
            disabled={createProductMutation.isPending || !name.trim()}
            className="w-full rounded-xl bg-primary py-3 font-semibold text-primary-foreground transition hover:bg-primary/92 disabled:opacity-50"
          >
            {createProductMutation.isPending ? "Creating…" : "Create product"}
          </button>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">
              Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Pro Plan, Consulting Session"
              className="w-full rounded-lg border border-input bg-surface px-4 py-3 text-foreground outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">
              Description{" "}
              <span className="font-normal text-muted-foreground">
                (optional)
              </span>
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full resize-none rounded-lg border border-input bg-surface px-4 py-3 text-foreground outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
        </div>
      </SlideOver>

      {/* Add price to a product */}
      <SlideOver
        open={!!priceDrawerFor}
        onClose={() => setPriceDrawerFor(null)}
        title={`Add a price — ${priceDrawerFor?.name ?? ""}`}
        icon={Tag}
        footer={
          <button
            onClick={() => createPriceMutation.mutate()}
            disabled={createPriceMutation.isPending || !priceAmount}
            className="w-full rounded-xl bg-primary py-3 font-semibold text-primary-foreground transition hover:bg-primary/92 disabled:opacity-50"
          >
            {createPriceMutation.isPending ? "Adding…" : "Add price"}
          </button>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-surface p-1">
            {(["ONE_TIME", "RECURRING"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setPriceType(t)}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                  priceType === t
                    ? "border border-border bg-card text-foreground shadow-sm"
                    : "text-muted-foreground"
                }`}
              >
                {t === "ONE_TIME" ? "One-time" : "Recurring"}
              </button>
            ))}
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">
              Amount
            </label>
            <div className="relative">
              <input
                type="number"
                step="0.01"
                value={priceAmount}
                onChange={(e) => setPriceAmount(e.target.value)}
                className="w-full rounded-lg border border-input bg-surface px-4 py-3 pr-16 text-foreground outline-none focus:ring-2 focus:ring-ring"
              />
              <span className="absolute inset-y-0 right-4 flex items-center text-sm text-muted-foreground">
                {merchant.currency}
              </span>
            </div>
          </div>

          {priceType === "RECURRING" && (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Billing interval
              </label>
              <select
                value={priceInterval}
                onChange={(e) => setPriceInterval(e.target.value)}
                className="w-full rounded-lg border border-input bg-surface px-4 py-3 text-foreground outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
                <option value="YEARLY">Yearly</option>
              </select>
            </div>
          )}
        </div>
      </SlideOver>
    </div>
  );
}
