import { useEffect, useState } from "react";
import { toast } from "sonner";
import api from "../../api/client";
import {
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import AuthLayout from "@/components/auth/AuthLayout";
import { useAuth } from "@/context/AuthContext";

function LoginPage() {
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [activeCountries, setActiveCountries] = useState<any[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const navigate = useNavigate();
  const { setHasToken } = useAuth();

  useEffect(() => {
    const fetchCountries = async () => {
      try {
        const countries = await api.getActiveCountries();
        setActiveCountries(countries);
      } catch (err) {
        console.error("Failed to fetch countries", err);
      }
    };
    fetchCountries();
  }, []);

  const [formData, setFormData] = useState({
    email: "",
    password: "",
    confirmPassword: "",
    businessName: "",
    country: "",
  });

  const handleChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: "" }));
  };

  const validate = () => {
    const next: Record<string, string> = {};
    if (!formData.email.trim()) next.email = "Enter your email address";
    if (!formData.password) next.password = "Enter your password";
    if (!isLogin) {
      if (formData.password && formData.password.length < 8)
        next.password = "Use at least 8 characters";
      if (!formData.businessName.trim())
        next.businessName = "Enter your business name";
      if (!formData.country) next.country = "Select your country";
      if (formData.confirmPassword !== formData.password)
        next.confirmPassword = "Passwords do not match";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      if (isLogin) {
        const res = await api.login(formData.email, formData.password);
        localStorage.setItem("access_token", res.data.data.accessToken);
        localStorage.setItem("user", JSON.stringify(res.data.data.user));
        setHasToken(true);
        toast.success("Login successful!");
        navigate("/dashboard");
      } else {
        await api.register({
          email: formData.email,
          password: formData.password,
          role: "MERCHANT",
          businessName: formData.businessName,
          country: formData.country,
        });
        toast.success("Registration successful! Please log in.");
        setIsLogin(true);
      }
    } catch (err: any) {
      const errorMessage =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err?.message ||
        (isLogin
          ? "Login failed. Check your credentials and try again."
          : "Registration failed. Check your details and try again.");
      toast.error(errorMessage, { duration: 4000 });
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSubmit();
    }
  };

  const toggleMode = () => {
    setIsLogin((v) => !v);
    setErrors({});
  };

  return (
    <AuthLayout
      panelSubtitle={
        isLogin
          ? "Sign back in to keep an eye on your transactions, payouts, and risk signals."
          : "Set up your merchant account and start accepting payments in minutes."
      }
    >
      <div className="mb-8">
        <h2 className="font-display text-[26px] font-bold tracking-tight text-foreground">
          {isLogin ? "Welcome back" : "Get started"}
        </h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {isLogin
            ? "Sign in to access your merchant dashboard"
            : "Create your merchant account in minutes"}
        </p>
      </div>

      <div className="space-y-4" onKeyDown={handleKeyDown}>
        <InputField
          label="Email address"
          icon={<Mail className="h-4.5 w-4.5" />}
          type="email"
          value={formData.email}
          onChange={(v: string) => handleChange("email", v)}
          disabled={loading}
          placeholder="you@company.com"
          error={errors.email}
          autoComplete="email"
        />

        {!isLogin && (
          <>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Country
              </label>
              <select
                name="country"
                value={formData.country}
                onChange={(e) => handleChange("country", e.target.value)}
                disabled={loading}
                className={`w-full rounded-lg border bg-surface px-3.5 py-2.5 text-sm text-foreground transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60 ${
                  errors.country ? "border-destructive" : "border-input"
                }`}
              >
                <option value="">Select your country</option>
                {activeCountries.map((country) => (
                  <option key={country.code} value={country.code}>
                    {country.flag} {country.name} ({country.currencySymbol}{" "}
                    {country.currency})
                  </option>
                ))}
              </select>
              {errors.country && (
                <p className="mt-1.5 text-[12.5px] text-destructive">
                  {errors.country}
                </p>
              )}
            </div>

            <InputField
              label="Business name"
              icon={<Building2 className="h-4.5 w-4.5" />}
              type="text"
              value={formData.businessName}
              onChange={(v: string) => handleChange("businessName", v)}
              disabled={loading}
              placeholder="Your Company Inc."
              error={errors.businessName}
              autoComplete="organization"
            />
          </>
        )}

        <InputField
          label="Password"
          icon={<Lock className="h-4.5 w-4.5" />}
          type={showPassword ? "text" : "password"}
          value={formData.password}
          onChange={(v: string) => handleChange("password", v)}
          disabled={loading}
          placeholder={isLogin ? "Enter your password" : "Min. 8 characters"}
          showToggle
          show={showPassword}
          onToggle={() => setShowPassword((v) => !v)}
          error={errors.password}
          autoComplete={isLogin ? "current-password" : "new-password"}
        />

        {!isLogin && (
          <InputField
            label="Confirm password"
            icon={<Lock className="h-4.5 w-4.5" />}
            type={showConfirmPassword ? "text" : "password"}
            value={formData.confirmPassword}
            onChange={(v: string) => handleChange("confirmPassword", v)}
            disabled={loading}
            placeholder="Confirm your password"
            showToggle
            show={showConfirmPassword}
            onToggle={() => setShowConfirmPassword((v) => !v)}
            error={errors.confirmPassword}
            autoComplete="new-password"
          />
        )}

        {isLogin && (
          <div className="-mt-1 flex items-center justify-end">
            <Link
              to="/forgot-password"
              className="text-[13px] font-medium text-secondary transition-colors hover:text-primary"
            >
              Forgot password?
            </Link>
          </div>
        )}

        <button
          onClick={handleSubmit}
          disabled={loading}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary py-3 text-[15px] font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/92 active:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="h-4.5 w-4.5 animate-spin" />
              {isLogin ? "Signing in…" : "Creating account…"}
            </>
          ) : (
            <>
              {isLogin ? "Sign in" : "Create account"}
              <ArrowRight className="h-4.5 w-4.5" />
            </>
          )}
        </button>

        {!isLogin && (
          <p className="text-center text-xs leading-relaxed text-muted-foreground">
            By creating an account, you agree to our{" "}
            <a href="#" className="text-secondary hover:underline">
              Terms of Service
            </a>{" "}
            and{" "}
            <a href="#" className="text-secondary hover:underline">
              Privacy Policy
            </a>
          </p>
        )}
      </div>

      <div className="mt-8 border-t border-border pt-6">
        <p className="text-center text-sm text-muted-foreground">
          {isLogin ? "Don't have an account?" : "Already have an account?"}{" "}
          <button
            onClick={toggleMode}
            disabled={loading}
            className="cursor-pointer font-semibold text-secondary transition-colors hover:text-primary"
          >
            {isLogin ? "Sign up" : "Sign in"}
          </button>
        </p>
      </div>
    </AuthLayout>
  );
}

const InputField = ({
  label,
  icon,
  type,
  value,
  onChange,
  disabled,
  placeholder,
  showToggle,
  show,
  onToggle,
  error,
  autoComplete,
}: any) => (
  <div>
    <label className="mb-1.5 block text-sm font-medium text-foreground">
      {label}
    </label>
    <div className="relative">
      <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted-foreground">
        {icon}
      </div>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        autoComplete={autoComplete}
        aria-invalid={!!error}
        className={`w-full rounded-lg border bg-surface py-2.5 pl-11 text-sm text-foreground placeholder:text-muted-foreground/70 transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60 ${
          showToggle ? "pr-11" : "pr-3.5"
        } ${error ? "border-destructive focus:ring-destructive" : "border-input"}`}
      />
      {showToggle && (
        <button
          type="button"
          onClick={onToggle}
          tabIndex={-1}
          className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-muted-foreground transition-colors hover:text-foreground"
          disabled={disabled}
        >
          {show ? (
            <EyeOff className="h-4.5 w-4.5" />
          ) : (
            <Eye className="h-4.5 w-4.5" />
          )}
        </button>
      )}
    </div>
    {error && <p className="mt-1.5 text-[12.5px] text-destructive">{error}</p>}
  </div>
);

export default LoginPage;
