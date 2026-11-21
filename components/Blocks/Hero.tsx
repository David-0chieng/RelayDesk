"use client"

import { Badge } from '@/components/ui/badge'
import { ShimmerButton } from "@/components/ui/shimmer-button"
import inboxDark from "@/public/screenshots/inbox-dark.webp"
import inboxLight from "@/public/screenshots/inbox-light.webp"
import { ArrowRight } from "lucide-react"
import { motion, type Variants } from "motion/react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"

// Animation variants for staggered children
const containerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
        opacity: 1,
        transition: {
            staggerChildren: 0.15,
            delayChildren: 0.1,
        },
    },
}

const fadeUpVariants: Variants = {
    hidden: {
        opacity: 0,
        y: 20,
    },
    visible: {
        opacity: 1,
        y: 0,
        transition: {
            duration: 0.5,
            ease: "easeOut",  // Using named easing instead of custom bezier
        },
    },
}

const scaleInVariants: Variants = {
    hidden: {
        opacity: 0,
        scale: 0.95,
    },
    visible: {
        opacity: 1,
        scale: 1,
        transition: {
            duration: 0.5,
            ease: "easeOut",
        },
    },
}

const Hero = () => {
    const router = useRouter()

    return (
        <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
        >
            {/* What's new */}
            <motion.div
                className="flex items-center justify-center"
                variants={fadeUpVariants}
            >
                <Badge
                    className="h-auto gap-2 text-sm font-medium px-4 py-2"
                    variant={'outline'}
                    render={<Link href="/#features" />}
                >
                    <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">New</span>
                    A help center your customers can search
                    <ArrowRight />
                </Badge>
            </motion.div>

            {/* Hero Text */}
            <div className="text-center mt-8">
                <motion.h1
                    className="text-4xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-6xl text-balance"
                    variants={fadeUpVariants}
                >
                    Answer every customer from one inbox.
                </motion.h1>
                <motion.p
                    className="mt-6 text-lg leading-8 text-gray-600 dark:text-gray-400 max-w-3xl mx-auto text-pretty"
                    variants={fadeUpVariants}
                >
                    RelayDesk puts WhatsApp, Instagram, Facebook, email and your website chat in one shared inbox.
                    Your team can see who&apos;s handling what, reply with saved answers and leave notes the customer never sees.
                </motion.p>
            </div>

            {/* Hero Actions */}
            <motion.div
                className="my-6 mb-12 flex flex-col items-center justify-center gap-3"
                variants={fadeUpVariants}
            >
                <ShimmerButton
                    onClick={() => router.push("/signup")}
                    onPointerEnter={() => router.prefetch("/signup")}
                >
                    Get Started
                </ShimmerButton>
                <p className="text-sm text-gray-500 dark:text-gray-400 text-center text-balance">
                    Free for small teams. Your website chat is ready the moment you sign up.
                </p>
            </motion.div>

            {/* Product preview: a screenshot of the real inbox; clicking it starts sign-up */}
            <motion.div
                className="relative"
                variants={scaleInVariants}
            >
                <Link
                    href="/signup"
                    aria-label="Create your RelayDesk workspace"
                    className="group relative block overflow-hidden rounded-xl border border-black/10 bg-white shadow-2xl shadow-black/10 outline-none focus-visible:ring-4 focus-visible:ring-amber-400/50 dark:border-white/10 dark:bg-black dark:shadow-black/40"
                >
                    {/* Both stay lazy so only the image for the active theme is downloaded;
                        the blur placeholder covers the wait. */}
                    <Image
                        src={inboxLight}
                        alt="RelayDesk support inbox with an open chat next to the customer's profile"
                        quality={90}
                        sizes="(min-width: 1280px) 1232px, calc(100vw - 48px)"
                        placeholder="blur"
                        fetchPriority="high"
                        className="block h-auto w-full transition-[filter] duration-200 group-hover:brightness-[0.97] dark:hidden"
                    />
                    <Image
                        src={inboxDark}
                        alt="RelayDesk support inbox with an open chat next to the customer's profile"
                        quality={90}
                        sizes="(min-width: 1280px) 1232px, calc(100vw - 48px)"
                        placeholder="blur"
                        fetchPriority="high"
                        className="hidden h-auto w-full transition-[filter] duration-200 group-hover:brightness-[0.92] dark:block"
                    />
                    <span className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 pointer-coarse:opacity-100 sm:bottom-8">
                        <span className="inline-flex items-center gap-2 rounded-full bg-gray-900/90 px-4 py-2 text-sm font-medium text-white shadow-lg backdrop-blur-sm dark:bg-white/90 dark:text-gray-900">
                            Set up your inbox
                            <ArrowRight className="size-4" />
                        </span>
                    </span>
                </Link>
            </motion.div>

        </motion.div>
    )
}

export default Hero