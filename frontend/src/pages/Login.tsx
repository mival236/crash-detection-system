import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Car, KeyRound, ArrowRight } from 'lucide-react';

const Login = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const navigate = useNavigate();

    const handleLogin = (e: React.FormEvent) => {
        e.preventDefault();
        // TODO: Implement actual login logic via API
        if (email && password) {
            navigate('/dashboard');
        }
    };

    return (
        <div className="min-h-screen bg-background flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden">
            {/* Background decoration */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-full flex justify-center pointer-events-none opacity-20">
                <div className="w-[800px] h-[800px] bg-primary/30 rounded-full blur-[120px] absolute -top-40 mix-blend-screen" />
                <div className="w-[600px] h-[600px] bg-danger/20 rounded-full blur-[100px] absolute bottom-0 right-0 mix-blend-screen" />
            </div>

            <div className="sm:mx-auto sm:w-full sm:max-w-md z-10">
                <div className="flex justify-center text-primary">
                    <ShieldCheck size={64} className="drop-shadow-[0_0_15px_rgba(59,130,246,0.5)]" />
                </div>
                <h2 className="mt-6 text-center text-4xl font-extrabold text-white tracking-tight">
                    SafeDrive IoT
                </h2>
                <p className="mt-2 text-center text-sm text-slate-400">
                    Smart Vehicle Crash Detection System
                </p>
            </div>

            <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md z-10">
                <div className="glass-panel py-8 px-4 sm:rounded-2xl sm:px-10">
                    <form className="space-y-6" onSubmit={handleLogin}>
                        <div>
                            <label className="block text-sm font-medium text-slate-300">
                                Email address
                            </label>
                            <div className="mt-1 relative rounded-md shadow-sm">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <Car className="h-5 w-5 text-slate-400" />
                                </div>
                                <input
                                    type="email"
                                    required
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="block w-full pl-10 bg-surface/50 border border-slate-700 rounded-lg py-3 text-white placeholder-slate-500 focus:ring-primary focus:border-primary transition-colors sm:text-sm outline-none"
                                    placeholder="admin@safedrive.com"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-slate-300">
                                Password
                            </label>
                            <div className="mt-1 relative rounded-md shadow-sm">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <KeyRound className="h-5 w-5 text-slate-400" />
                                </div>
                                <input
                                    type="password"
                                    required
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="block w-full pl-10 bg-surface/50 border border-slate-700 rounded-lg py-3 text-white placeholder-slate-500 focus:ring-primary focus:border-primary transition-colors sm:text-sm outline-none"
                                    placeholder="••••••••"
                                />
                            </div>
                        </div>

                        <div className="flex items-center justify-between">
                            <div className="flex items-center">
                                <input
                                    id="remember-me"
                                    type="checkbox"
                                    className="h-4 w-4 rounded bg-surface border-slate-700 text-primary focus:ring-primary focus:ring-offset-background"
                                />
                                <label htmlFor="remember-me" className="ml-2 block text-sm text-slate-300">
                                    Remember me
                                </label>
                            </div>
                            <div className="text-sm">
                                <a href="#" className="font-medium text-primary hover:text-blue-400 transition-colors">
                                    Forgot password?
                                </a>
                            </div>
                        </div>

                        <div>
                            <button
                                type="submit"
                                className="w-full flex justify-center items-center py-3 px-4 rounded-lg text-sm font-semibold text-white bg-primary hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary focus:ring-offset-background transition-all hover:shadow-[0_0_20px_rgba(59,130,246,0.4)] group"
                            >
                                Sign in to Dashboard
                                <ArrowRight className="ml-2 h-4 w-4 group-hover:translate-x-1 transition-transform" />
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default Login;
