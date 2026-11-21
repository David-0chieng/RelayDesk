"use client";

import { cn } from "@/lib/utils";
import {
    AtSign,
    BarChart3,
    BookOpen,
    Inbox,
    MessageSquareText,
    UserCheck,
    UserRound,
    Webhook,
    Workflow,
} from "lucide-react";
import { motion } from "motion/react";

export function FeaturesSection() {
    const features = [
        {
            title: "One list for every channel",
            description:
                "WhatsApp, Instagram, Facebook, email and website chat land in the same queue. Sort by newest or by who has waited longest, and filter by channel when you need to.",
            icon: <Inbox />,
        },
        {
            title: "Clear ownership",
            description:
                "Assign a conversation and it moves to that person's Mine folder. Unassigned shows what nobody has picked up yet, so customers don't fall through the gaps.",
            icon: <UserCheck />,
        },
        {
            title: "Notes and @mentions",
            description:
                "Ask a colleague for help right inside the conversation. Notes stay internal, and a mention drops the chat into their Mentions folder.",
            icon: <AtSign />,
        },
        {
            title: "Saved replies",
            description: "Keep answers to the questions you get every day, like delivery times or M-Pesa reversals, one click away in the reply box.",
            icon: <MessageSquareText />,
        },
        {
            title: "The customer, next to the chat",
            description: "Contact details, past tickets and satisfaction scores sit beside every conversation, so nobody has to ask the customer twice.",
            icon: <UserRound />,
        },
        {
            title: "Reports people actually read",
            description:
                "First response time, time to resolve, satisfaction and your busiest hours, for the whole team or one person. Download the conversations behind the numbers as a CSV.",
            icon: <BarChart3 />,
        },
        {
            title: "Rules that sort the queue",
            description:
                "Send refund requests to Billing, tag VIP customers, raise the priority when someone mentions a broken order. Response targets warn you before a reply is late.",
            icon: <Workflow />,
        },
        {
            title: "A help center that answers first",
            description:
                "Publish answers to the questions you get every week. Customers search them any time of day, and if they're still stuck, the chat is one click away.",
            icon: <BookOpen />,
        },
        {
            title: "Plugs into your own systems",
            description:
                "Signed webhooks for new conversations, messages and ratings, and an API to add customers, post replies or close conversations from your shop or CRM.",
            icon: <Webhook />,
        },
    ];
    return (
        <div id="features" className="max-w-7xl mx-auto py-16">
            <motion.div
                className="text-center mb-16"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.5 }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            >
                <h2 className="text-4xl md:text-5xl font-bold mb-4 text-neutral-800 dark:text-neutral-100">
                    Fewer tabs, fewer missed messages
                </h2>
                <p className="text-lg md:text-xl text-neutral-600 dark:text-neutral-400 max-w-3xl mx-auto">
                    Everything about a customer conversation stays in one place, from the first message to the follow-up
                    a week later.
                </p>
            </motion.div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 relative z-10">
                {features.map((feature, index) => (
                    <Feature key={feature.title} {...feature} index={index} />
                ))}
            </div>
        </div>
    );
}

const Feature = ({
    title,
    description,
    icon,
    index,
}: {
    title: string;
    description: string;
    icon: React.ReactNode;
    index: number;
}) => {
    return (
        <motion.div
            className={cn(
                "flex flex-col lg:border-r  py-10 relative group/feature dark:border-neutral-800",
                index % 3 === 0 && "lg:border-l dark:border-neutral-800",
                index < 6 && "lg:border-b dark:border-neutral-800"
            )}
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{
                duration: 0.5,
                delay: index * 0.15,
                ease: [0.22, 1, 0.36, 1],
            }}
        >
            {index < 6 && (
                <div className="opacity-0 group-hover/feature:opacity-100 transition duration-200 absolute inset-0 h-full w-full bg-linear-to-t from-neutral-100 dark:from-neutral-800 to-transparent pointer-events-none" />
            )}
            {index >= 6 && (
                <div className="opacity-0 group-hover/feature:opacity-100 transition duration-200 absolute inset-0 h-full w-full bg-linear-to-b from-neutral-100 dark:from-neutral-800 to-transparent pointer-events-none" />
            )}
            <div className="mb-4 relative z-10 px-10 text-neutral-600 dark:text-neutral-400 group-hover/feature:text-primary group-hover/feature:scale-101 transition duration-200">
                {icon}
            </div>
            <div className="text-lg font-bold mb-2 relative z-10 px-10">
                <div className="absolute left-0 inset-y-0 h-6 group-hover/feature:h-8 w-1 rounded-tr-full rounded-br-full bg-neutral-300 dark:bg-neutral-700 group-hover/feature:bg-primary transition-all duration-200 origin-center" />
                <span className="group-hover/feature:translate-x-2 transition duration-200 inline-block text-neutral-800 dark:text-neutral-100">
                    {title}
                </span>
            </div>
            <p className="text-sm text-neutral-600 dark:text-neutral-300 max-w-xs relative z-10 px-10">
                {description}
            </p>
        </motion.div>
    );
};
