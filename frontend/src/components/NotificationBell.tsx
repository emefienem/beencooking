// src/components/NotificationBell.tsx
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  CheckCheck,
  Receipt,
  XCircle,
  Scale,
  Trophy,
  Wallet,
  Webhook,
  ShieldCheck,
  RotateCw,
  Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { AppNotification } from "@/types/index.types";
import api from "@/api/client";

const TYPE_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  PAYMENT_SUCCEEDED: Receipt,
  PAYMENT_FAILED: XCircle,
  REFUND_CREATED: RotateCw,
  DISPUTE_OPENED: Scale,
  DISPUTE_RESOLVED: Trophy,
  PAYOUT_SUCCEEDED: Wallet,
  PAYOUT_FAILED: XCircle,
  WEBHOOK_CONFIGURED: Webhook,
  WEBHOOK_VERIFIED: ShieldCheck,
  WEBHOOK_SECRET_ROTATED: Webhook,
  SYSTEM: Info,
};

const TYPE_ACCENT: Record<string, string> = {
  PAYMENT_SUCCEEDED: "bg-success/12 text-success",
  PAYMENT_FAILED: "bg-destructive/12 text-destructive",
  REFUND_CREATED: "bg-secondary/12 text-secondary",
  DISPUTE_OPENED: "bg-warning/15 text-warning-foreground",
  DISPUTE_RESOLVED: "bg-success/12 text-success",
  PAYOUT_SUCCEEDED: "bg-success/12 text-success",
  PAYOUT_FAILED: "bg-destructive/12 text-destructive",
  WEBHOOK_CONFIGURED: "bg-primary/8 text-primary",
  WEBHOOK_VERIFIED: "bg-success/12 text-success",
  WEBHOOK_SECRET_ROTATED: "bg-primary/8 text-primary",
  SYSTEM: "bg-muted text-muted-foreground",
};

function timeAgo(dateStr: string): string {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

function NotificationRow({
  notification,
  onRead,
}: {
  notification: AppNotification;
  onRead: (id: string) => void;
}) {
  const Icon = TYPE_ICON[notification.type] ?? Info;
  const accent =
    TYPE_ACCENT[notification.type] ?? "bg-muted text-muted-foreground";

  return (
    <button
      onClick={() => !notification.read && onRead(notification.id)}
      className={`flex w-full items-start gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-accent/50 ${
        notification.read ? "" : "bg-accent/25"
      }`}
    >
      <div
        className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${accent}`}
      >
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-sm font-medium text-foreground">
            {notification.title}
          </p>
          {!notification.read && (
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-secondary" />
          )}
        </div>
        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
          {notification.body}
        </p>
        <div className="mt-1 flex items-center gap-2">
          <p className="text-[11px] text-muted-foreground">
            {timeAgo(notification.createdAt)}
          </p>
          {notification.environment && (
            <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              {notification.environment}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();

  const { data: unreadCount = 0 } = useQuery({
    queryKey: ["notifications", "unread-count"],
    queryFn: () => api.getUnreadNotificationCount(),
    refetchInterval: 30000, // poll every 30s — cheap enough, no websocket infra needed
  });

  const { data: notifications, isLoading } = useQuery<AppNotification[]>({
    queryKey: ["notifications", "list"],
    queryFn: () => api.getNotifications({ limit: 20 }),
    enabled: open, // only fetch the list when the popover is actually opened
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => api.markNotificationRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => api.markAllNotificationsRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative h-10 w-10 rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <Badge className="absolute -right-0.5 -top-0.5 h-4 min-w-4 justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground hover:bg-destructive">
              {unreadCount > 9 ? "9+" : unreadCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        className="w-96 rounded-2xl border-border p-0"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h3 className="text-sm font-semibold text-foreground">
            Notifications
          </h3>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => markAllReadMutation.mutate()}
              disabled={markAllReadMutation.isPending}
              className="h-7 gap-1.5 px-2 text-xs text-secondary hover:text-secondary"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </Button>
          )}
        </div>

        <ScrollArea className="h-100">
          <div className="space-y-1 p-2">
            {isLoading ? (
              [...Array(4)].map((_, i) => (
                <div
                  key={i}
                  className="h-16 animate-pulse rounded-xl bg-muted"
                />
              ))
            ) : notifications?.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-14 text-center">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-muted text-muted-foreground">
                  <Bell className="h-4.5 w-4.5" />
                </div>
                <p className="text-sm font-medium text-foreground">
                  You're all caught up
                </p>
                <p className="text-xs text-muted-foreground">
                  New notifications will appear here.
                </p>
              </div>
            ) : (
              notifications?.map((n) => (
                <NotificationRow
                  key={n.id}
                  notification={n}
                  onRead={(id) => markReadMutation.mutate(id)}
                />
              ))
            )}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
