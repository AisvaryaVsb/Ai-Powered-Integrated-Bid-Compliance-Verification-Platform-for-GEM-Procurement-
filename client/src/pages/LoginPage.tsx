import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { motion } from 'framer-motion';
import { Eye, EyeOff, ShieldCheck, CheckCircle2, Sparkles, FileCheck2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface LoginForm {
  email: string;
  password: string;
}

const ROLE_PRESETS = [
  { label: 'Super Admin', email: 'admin@gemverify.gov.in' },
  { label: 'Procurement', email: 'procurement@gemverify.gov.in' },
  { label: 'Evaluator', email: 'evaluator@gemverify.gov.in' },
  { label: 'Vendor', email: 'vendor@bharattech.in' },
];

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [selectedPreset, setSelectedPreset] = useState('admin@gemverify.gov.in');

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginForm>({
    defaultValues: { email: 'admin@gemverify.gov.in', password: 'Password@123' },
  });

  const onSubmit = async (data: LoginForm) => {
    setSubmitting(true);
    try {
      const user = await login(data.email, data.password);
      showToast('success', 'Welcome back', `Signed in as ${user.fullName} (${user.roleDisplayName})`);
      navigate('/');
    } catch (err) {
      showToast('error', 'Login Failed', err instanceof Error ? err.message : 'Invalid credentials');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F5F3] text-[#202124] flex items-center justify-center p-4 sm:p-8">
      <div className="max-w-5xl w-full grid lg:grid-cols-12 rounded-[32px] overflow-hidden bg-white border border-[#E5E7EB] shadow-[0_18px_50px_-16px_rgba(32,33,36,0.1)]">
        {/* Left Light Pastel Welcome Panel */}
        <div className="lg:col-span-6 p-8 sm:p-10 bg-gradient-to-br from-[#D5EAE5]/70 via-[#F3F5F3] to-[#F8D8E8]/60 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#E5E7EB]">
          <div>
            <div className="flex items-center gap-3 mb-8">
              <div className="w-10 h-10 rounded-full bg-[#FFFFFF] border border-[#E5E7EB] text-[#202124] flex items-center justify-center font-display font-extrabold text-sm shadow-2xs">
                G.
              </div>
              <div>
                <span className="font-display font-bold text-lg text-[#202124] block leading-none">GeMVerify AI</span>
                <span className="text-[11px] text-[#777777]">Procurement Compliance Suite</span>
              </div>
            </div>

            <h1 className="font-display text-3xl font-bold text-[#202124] leading-tight">
              AI-Powered Bid Compliance for GeM Procurement
            </h1>
            <p className="text-sm text-[#777777] mt-3 leading-relaxed">
              Manage tenders, verify vendor documents with OCR & AI, run automated compliance checks, and generate audit-ready evaluation reports.
            </p>

            <div className="mt-7 space-y-3">
              <div className="p-4 rounded-2xl bg-white/90 border border-[#E5E7EB] flex items-start gap-3">
                <span className="p-2 rounded-xl bg-[#D5EAE5] text-[#202124]">
                  <Sparkles className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-xs font-bold text-[#202124]">AI Document & OCR Verification</p>
                  <p className="text-[11px] text-[#777777] mt-0.5">Extracts GSTIN, PAN, turnover, and expiry dates automatically.</p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white/90 border border-[#E5E7EB] flex items-start gap-3">
                <span className="p-2 rounded-xl bg-[#DCCFEB] text-[#202124]">
                  <FileCheck2 className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-xs font-bold text-[#202124]">Technical & Financial Evaluation</p>
                  <p className="text-[11px] text-[#777777] mt-0.5">Side-by-side L1 bidder comparisons with evidence citations.</p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white/90 border border-[#E5E7EB] flex items-start gap-3">
                <span className="p-2 rounded-xl bg-[#FFE8A8] text-[#202124]">
                  <ShieldCheck className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-xs font-bold text-[#202124]">Officer-Governed Approvals</p>
                  <p className="text-[11px] text-[#777777] mt-0.5">Full RBAC permissions and immutable audit logging.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-[#E5E7EB] flex items-center justify-between text-[11px] text-[#777777]">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#202124]" /> Light Pastel Workspace
            </span>
            <span>PostgreSQL · Prisma · AI</span>
          </div>
        </div>

        {/* Right Pure White Login Form */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-6 p-8 sm:p-10 bg-white flex flex-col justify-center"
        >
          <div className="mb-6">
            <h2 className="font-display text-2xl font-bold text-[#202124]">Hi there, welcome back</h2>
            <p className="text-xs text-[#777777] mt-1">Sign in to access your 10 GeM procurement modules.</p>
          </div>

          <div className="mb-5">
            <p className="text-[11px] font-semibold text-[#777777] mb-2">Role Quick-Select (Password: Password@123)</p>
            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-2xl bg-[#F3F5F3] border border-[#E5E7EB]">
              {ROLE_PRESETS.map((preset) => {
                const active = selectedPreset === preset.email;
                return (
                  <button
                    key={preset.email}
                    type="button"
                    onClick={() => {
                      setSelectedPreset(preset.email);
                      setValue('email', preset.email);
                      setValue('password', 'Password@123');
                    }}
                    className={`py-2 px-1 rounded-xl text-[11px] font-semibold transition ${
                      active
                        ? 'bg-[#D5EAE5] text-[#202124] shadow-2xs'
                        : 'text-[#777777] hover:text-[#202124]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#202124] mb-1.5">Email*</label>
              <input
                type="email"
                {...register('email', { required: 'Email is required' })}
                className="w-full px-4 py-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F3F5F3] text-sm text-[#202124] placeholder:text-[#777777] outline-none focus:bg-white focus:border-[#202124] transition"
                placeholder="email@example.com"
              />
              {errors.email && <p className="text-[11px] text-[#D95367] mt-1">{errors.email.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#202124] mb-1.5">Password*</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  {...register('password', { required: 'Password is required' })}
                  className="w-full px-4 pr-10 py-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F3F5F3] text-sm text-[#202124] placeholder:text-[#777777] outline-none focus:bg-white focus:border-[#202124] transition"
                  placeholder="••••••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#777777] hover:text-[#202124]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.password && <p className="text-[11px] text-[#D95367] mt-1">{errors.password.message}</p>}
            </div>

            <div className="flex items-center justify-between text-xs pt-0.5">
              <label className="inline-flex items-center gap-2 text-[#777777] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-[#E5E7EB]"
                />
                Remember me
              </label>
              <span className="text-[#777777] text-[11px]">Demo: Password@123</span>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-full bg-[#D5EAE5] hover:bg-[#c5e2db] text-[#202124] font-bold text-sm transition disabled:opacity-60 cursor-pointer border border-[#BBDAD2]"
            >
              {submitting ? 'Signing In...' : 'Log In'}
            </button>
          </form>

          <p className="text-center text-xs text-[#777777] mt-5">
            Don’t have an account?{' '}
            <Link to="/register" className="font-bold text-[#202124] hover:underline">
              Sign Up
            </Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
}
