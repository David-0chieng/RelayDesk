import Link from 'next/link';

import { ContactDialog } from '@/components/contact-dialog';
import { RelayDeskMark } from '@/components/relaydesk-logo';

const linkClass = "text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors";

export const Footer = () => {
    return (
        <footer className="border-t border-gray-200 dark:border-gray-800 mt-24">
            <div className="mx-auto max-w-7xl px-6 py-12">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
                    {/* Brand Section */}
                    <div className="col-span-2">
                        <Link href="/" className="mb-4 inline-flex items-center gap-2">
                            <span className="flex size-8 items-center justify-center rounded-lg bg-[#12171E]">
                                <RelayDeskMark className="size-6" />
                            </span>
                            <span className="text-xl font-bold text-gray-900 dark:text-white">RelayDesk</span>
                        </Link>
                        <p className="max-w-xs text-sm text-gray-600 dark:text-gray-400 text-pretty">
                            A shared inbox for WhatsApp, Instagram, Facebook, email and website chat. Made in Nairobi.
                        </p>
                    </div>

                    {/* Product Links */}
                    <div>
                        <h4 className="text-sm font-semibold text-gray-900 dark:text-white mb-4">
                            Product
                        </h4>
                        <ul className="space-y-2">
                            <li>
                                <Link href="/#features" className={linkClass}>
                                    Features
                                </Link>
                            </li>
                            <li>
                                <Link href="/#pricing" className={linkClass}>
                                    Pricing
                                </Link>
                            </li>
                            <li>
                                <Link href="/#faq" className={linkClass}>
                                    FAQ
                                </Link>
                            </li>
                            <li>
                                <Link href="/docs" className={linkClass}>
                                    Developer docs
                                </Link>
                            </li>
                            <li>
                                <Link href="/docs/api" className={linkClass}>
                                    API reference
                                </Link>
                            </li>
                        </ul>
                    </div>

                    {/* Company Links */}
                    <div>
                        <h4 className="text-sm font-semibold text-gray-900 dark:text-white mb-4">
                            Get started
                        </h4>
                        <ul className="space-y-2">
                            <li>
                                <Link href="/signup" className={linkClass}>
                                    Create an account
                                </Link>
                            </li>
                            <li>
                                <Link href="/login" className={linkClass}>
                                    Sign in
                                </Link>
                            </li>
                            <li>
                                <ContactDialog
                                    topic="question"
                                    trigger={<button type="button" className={`${linkClass} cursor-pointer`} />}
                                >
                                    Contact
                                </ContactDialog>
                            </li>
                        </ul>
                    </div>
                </div>

                {/* Copyright */}
                <div className="mt-12 pt-8 border-t border-gray-200 dark:border-gray-800">
                    <p className="text-sm text-gray-600 dark:text-gray-400 text-center">
                        © {new Date().getFullYear()} RelayDesk. All rights reserved.
                    </p>
                </div>
            </div>
        </footer>
    );
};
