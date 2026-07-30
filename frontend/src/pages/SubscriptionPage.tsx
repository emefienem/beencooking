import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import toast from "react-hot-toast";
import { Check, Copy, Edit3, Loader2, Plus, RefreshCw, X } from "lucide-react";

import api from "@/api/client";
import { useMerchant } from "@/context/AuthContext";

type BillingInterval = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";

type SubscriptionPlanStatus = "ACTIVE" | "INACTIVE" | "ARCHIVED";

type SubscriptionPlan = {
  id: string;
  name: string;
  description?: string | null;
  amount: number;
  currency: string;
  interval: BillingInterval;
  setupFee?: number | null;
  trialPeriodDays?: number | null;
  features: string[];
  status: SubscriptionPlanStatus;
  maxSubscribers?: number | null;
  maxAmount?: number | null;
  createdAt: string;
  updatedAt: string;
  _count?: {
    subscriptions?: number;
  };
};

type UpdateSubscriptionPlanData = {
  name?: string;
  description?: string;
  amount?: number;
  interval?: BillingInterval;
  trialPeriodDays?: number;
  setupFee?: number;
  features?: string[];
  maxSubscribers?: number;
  maxAmount?: number;
  status?: SubscriptionPlanStatus;
};

const SubscriptionPlansPage = () => {
  const merchant = useMerchant();
  const environment = api.getEnvironment();
  const queryClient = useQueryClient();

  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null);

  const [copiedPlanId, setCopiedPlanId] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["subscription-plans", merchant.id, environment],
    queryFn: async () => {
      const res = await api.getSubscriptionPlans();
      return res.data.data as SubscriptionPlan[];
    },
    enabled: !!merchant.id,
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: UpdateSubscriptionPlanData;
    }) => {
      const res = await api.updateSubscriptionPlan(id, data);
      return res.data.data;
    },

    onSuccess: () => {
      toast.success("Subscription plan updated");

      queryClient.invalidateQueries({
        queryKey: ["subscription-plans", merchant.id, environment],
      });

      setEditingPlan(null);
    },

    onError: (error: any) => {
      toast.error(
        error?.response?.data?.error ||
          error?.message ||
          "Failed to update subscription plan",
      );
    },
  });

  const copySubscriptionLink = async (plan: SubscriptionPlan) => {
    const link = `${window.location.origin}/subscribe/${environment.toLowerCase()}/${plan.id}`;

    await navigator.clipboard.writeText(link);

    setCopiedPlanId(plan.id);

    toast.success("Subscription link copied");

    setTimeout(() => {
      setCopiedPlanId(null);
    }, 2000);
  };

  if (isLoading) {
    return (
      <div className="p-10 flex justify-center">
        <RefreshCw className="w-6 h-6 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-10 text-center">
        <p className="text-sm text-gray-500">
          Failed to load subscription plans.
        </p>

        <button
          onClick={() => refetch()}
          className="mt-4 px-4 py-2 rounded-lg bg-indigo-600 text-white"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">
            Subscription Plans
          </h1>

          <p className="text-sm text-gray-500 mt-1">
            Create and manage the recurring payment plans your customers can
            subscribe to.
          </p>
        </div>

        <button
          onClick={() => {
            // Navigate to your existing create-payment page
            // or replace this with your router navigation.
            window.location.href = "/dashboard/payment-link";
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="w-4 h-4" />
          Create plan
        </button>
      </div>

      {/* Empty state */}
      {!data?.length && (
        <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
          <h3 className="font-semibold text-gray-900">
            No subscription plans yet
          </h3>

          <p className="mt-1 text-sm text-gray-500">
            Create your first recurring payment plan to start accepting
            subscriptions.
          </p>
        </div>
      )}

      {/* Plans */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {data?.map((plan) => {
          const subscriberCount = plan._count?.subscriptions ?? 0;

          const link = `${window.location.origin}/subscribe/${environment.toLowerCase()}/${plan.id}`;

          return (
            <div
              key={plan.id}
              className="rounded-xl border border-gray-200 bg-white shadow-sm"
            >
              <div className="p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-semibold text-gray-900">
                        {plan.name}
                      </h2>

                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          plan.status === "ACTIVE"
                            ? "bg-green-100 text-green-700"
                            : plan.status === "INACTIVE"
                              ? "bg-gray-100 text-gray-700"
                              : "bg-red-100 text-red-700"
                        }`}
                      >
                        {plan.status}
                      </span>
                    </div>

                    {plan.description && (
                      <p className="mt-1 text-sm text-gray-500">
                        {plan.description}
                      </p>
                    )}
                  </div>

                  <button
                    onClick={() => setEditingPlan(plan)}
                    className="p-2 rounded-lg hover:bg-gray-100 text-gray-500"
                    title="Edit plan"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                </div>

                <div className="mt-6">
                  <div className="text-3xl font-bold text-gray-900">
                    {plan.currency} {Number(plan.amount).toFixed(2)}
                  </div>

                  <div className="text-sm text-gray-500 mt-1">
                    per {plan.interval.toLowerCase()}
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-lg bg-gray-50 p-3">
                    <p className="text-xs text-gray-500">Subscribers</p>

                    <p className="mt-1 font-semibold text-gray-900">
                      {subscriberCount}
                    </p>
                  </div>

                  <div className="rounded-lg bg-gray-50 p-3">
                    <p className="text-xs text-gray-500">Trial</p>

                    <p className="mt-1 font-semibold text-gray-900">
                      {plan.trialPeriodDays
                        ? `${plan.trialPeriodDays} days`
                        : "None"}
                    </p>
                  </div>
                </div>

                {plan.features?.length > 0 && (
                  <div className="mt-5 space-y-2">
                    {plan.features.map((feature) => (
                      <div
                        key={feature}
                        className="flex items-center gap-2 text-sm text-gray-600"
                      >
                        <Check className="w-4 h-4 text-green-600" />
                        {feature}
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-6 pt-5 border-t border-gray-100">
                  <div className="flex items-center gap-2">
                    <input
                      value={link}
                      readOnly
                      className="min-w-0 flex-1 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-600"
                    />

                    <button
                      onClick={() => copySubscriptionLink(plan)}
                      className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium hover:bg-gray-50"
                    >
                      {copiedPlanId === plan.id ? (
                        <>
                          <Check className="w-4 h-4" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Edit modal */}
      {editingPlan && (
        <EditPlanModal
          plan={editingPlan}
          isPending={updateMutation.isPending}
          onClose={() => setEditingPlan(null)}
          onSave={(data) => {
            updateMutation.mutate({
              id: editingPlan.id,
              data,
            });
          }}
        />
      )}
    </div>
  );
};

type EditPlanModalProps = {
  plan: SubscriptionPlan;
  isPending: boolean;
  onClose: () => void;
  onSave: (data: UpdateSubscriptionPlanData) => void;
};

const EditPlanModal = ({
  plan,
  isPending,
  onClose,
  onSave,
}: EditPlanModalProps) => {
  const [name, setName] = useState(plan.name);
  const [description, setDescription] = useState(plan.description ?? "");
  const [amount, setAmount] = useState(String(plan.amount));
  const [interval, setInterval] = useState<BillingInterval>(plan.interval);
  const [trialPeriodDays, setTrialPeriodDays] = useState(
    plan.trialPeriodDays ? String(plan.trialPeriodDays) : "",
  );
  const [setupFee, setSetupFee] = useState(
    plan.setupFee ? String(plan.setupFee) : "",
  );
  const [status, setStatus] = useState<SubscriptionPlanStatus>(plan.status);

  const submit = () => {
    if (!name.trim()) {
      toast.error("Plan name is required");
      return;
    }

    if (!amount || Number(amount) <= 0) {
      toast.error("Enter a valid amount");
      return;
    }

    onSave({
      name: name.trim(),
      description: description.trim() || undefined,
      amount: Number(amount),
      interval,
      trialPeriodDays: trialPeriodDays ? Number(trialPeriodDays) : undefined,
      setupFee: setupFee ? Number(setupFee) : undefined,
      status,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b p-6">
          <div>
            <h2 className="font-semibold text-gray-900">
              Edit subscription plan
            </h2>

            <p className="text-sm text-gray-500 mt-1">
              Update the plan configuration.
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-gray-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Plan name</label>

            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border px-3 py-2.5"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">
              Description
            </label>

            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full rounded-lg border px-3 py-2.5 resize-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Amount</label>

              <input
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-lg border px-3 py-2.5"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">
                Billing interval
              </label>

              <select
                value={interval}
                onChange={(e) => setInterval(e.target.value as BillingInterval)}
                className="w-full rounded-lg border px-3 py-2.5"
              >
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
                <option value="YEARLY">Yearly</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">
                Trial period
              </label>

              <input
                type="number"
                min="0"
                value={trialPeriodDays}
                onChange={(e) => setTrialPeriodDays(e.target.value)}
                placeholder="Days"
                className="w-full rounded-lg border px-3 py-2.5"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">
                Setup fee
              </label>

              <input
                type="number"
                min="0"
                step="0.01"
                value={setupFee}
                onChange={(e) => setSetupFee(e.target.value)}
                className="w-full rounded-lg border px-3 py-2.5"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Status</label>

            <select
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as SubscriptionPlanStatus)
              }
              className="w-full rounded-lg border px-3 py-2.5"
            >
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t p-6">
          <button
            onClick={onClose}
            disabled={isPending}
            className="px-4 py-2.5 rounded-lg border text-sm font-medium"
          >
            Cancel
          </button>

          <button
            onClick={submit}
            disabled={isPending}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold disabled:opacity-50"
          >
            {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
            Save changes
          </button>
        </div>
      </div>
    </div>
  );
};

export default SubscriptionPlansPage;
