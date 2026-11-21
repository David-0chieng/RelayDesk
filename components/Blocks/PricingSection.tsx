"use client"

import { ContactDialog } from '@/components/contact-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import { Check } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

const plans = [
    {
        name: 'Free',
        description: 'For trying RelayDesk with a small team.',
        monthlyPrice: 0,
        yearlyPrice: 0,
        features: [
            '2 team members',
            'Website chat and email',
            'Saved replies',
            '30 days of conversation history'
        ],
        cta: 'Get Started',
        href: '/signup',
        popular: false
    },
    {
        name: 'Pro',
        description: 'For growing teams answering customers on several channels.',
        monthlyPrice: 29,
        yearlyPrice: 24,
        features: [
            'Up to 10 team members',
            'WhatsApp, Instagram and Facebook',
            'Internal notes and @mentions',
            'Analytics and CSV reports',
            'Full conversation history',
            'Email support'
        ],
        cta: 'Start Free Trial',
        href: '/signup',
        popular: true,
        includesPrevious: 'Everything in Free, plus'
    },
    {
        name: 'Business',
        description: 'For larger support teams that need more control.',
        monthlyPrice: 99,
        yearlyPrice: 79,
        features: [
            'Unlimited team members',
            'Admin and agent roles',
            'Several brands in one workspace',
            'API access',
            'Priority support on WhatsApp',
            'Help moving from your current tool'
        ],
        cta: 'Contact Sales',
        popular: false,
        includesPrevious: 'Everything in Pro, plus'
    }
]

function ctaClassName(popular: boolean) {
    return cn(
        'w-full cursor-pointer my-2 rounded-full h-9 px-4',
        popular
            ? 'shadow-md border-[0.5px] border-white/25 shadow-black/20 bg-primary ring-1 ring-primary/15 text-primary-foreground hover:bg-primary/90'
            : 'shadow-sm shadow-black/15 border border-transparent bg-background ring-1 ring-foreground/10 hover:bg-muted/50'
    )
}

export function PricingSection() {
    const [isYearly, setIsYearly] = useState(false)

    return (
        <section id="pricing" className="py-24 sm:py-32 border bg-muted/40 rounded-xl">
            <div className="container mx-auto px-4 sm:px-6 lg:px-8">
                {/* Section Header */}
                <div className="mx-auto max-w-2xl text-center mb-12">
                    <Badge variant="outline" className="mb-4">Pricing</Badge>
                    <h2 className="text-3xl font-bold tracking-tight sm:text-4xl mb-4">
                        Pick a plan that fits your team
                    </h2>
                    <p className="text-lg text-muted-foreground mb-8">
                        Start free with two teammates. Move up when you need more people or want WhatsApp, Instagram and Facebook in the inbox.
                    </p>

                    {/* Billing Toggle */}
                    <div className="flex items-center justify-center mb-2">
                        <ToggleGroup
                            value={[isYearly ? "yearly" : "monthly"]}
                            onValueChange={(value) => setIsYearly(value[0] === "yearly")}
                            className="bg-secondary text-secondary-foreground border-none rounded-full p-1 cursor-pointer shadow-none"
                        >
                            <ToggleGroupItem
                                value="monthly"
                                className="data-pressed:bg-background data-pressed:border-border border-transparent border px-6 !rounded-full data-pressed:text-foreground hover:bg-transparent cursor-pointer transition-colors"
                            >
                                Monthly
                            </ToggleGroupItem>
                            <ToggleGroupItem
                                value="yearly"
                                className="data-pressed:bg-background data-pressed:border-border border-transparent border px-6 !rounded-full data-pressed:text-foreground hover:bg-transparent cursor-pointer transition-colors"
                            >
                                Annually
                            </ToggleGroupItem>
                        </ToggleGroup>
                    </div>

                    <p className="text-sm text-muted-foreground">
                        <span className="text-primary font-semibold">Save up to 20%</span> with annual billing
                    </p>
                </div>

                {/* Pricing Cards */}
                <div className="mx-auto max-w-6xl">
                    <div>
                        <div className="grid lg:grid-cols-3">
                            {plans.map((plan, index) => (
                                <div
                                    key={index}
                                    className={`p-8 grid grid-rows-subgrid row-span-4 gap-6 ${plan.popular
                                        ? 'my-2 mx-4 rounded-xl bg-card border-transparent shadow-xl ring-1 ring-foreground/10 backdrop-blur'
                                        : 'my-2 mx-4 rounded-xl bg-muted border scale-99'
                                        }`}
                                >
                                    {/* Plan Header */}
                                    <div>
                                        <div className="text-lg font-medium tracking-tight mb-2">{plan.name}</div>
                                        <div className="text-muted-foreground text-balance text-sm">{plan.description}</div>
                                    </div>

                                    {/* Pricing */}
                                    <div>
                                        <div className="text-4xl font-bold mb-1">
                                            {plan.name === 'Lifetime' ? (
                                                `$${plan.monthlyPrice}`
                                            ) : plan.name === 'Free' ? (
                                                '$0'
                                            ) : (
                                                `$${isYearly ? plan.yearlyPrice : plan.monthlyPrice}`
                                            )}
                                        </div>
                                        <div className="text-muted-foreground text-sm">
                                            {plan.name === 'Lifetime' ? 'One-time payment' : 'Per month'}
                                        </div>
                                    </div>

                                    {/* CTA Button */}
                                    <div>
                                        {plan.href ? (
                                            <Button
                                                className={ctaClassName(plan.popular)}
                                                variant={plan.popular ? 'default' : 'secondary'}
                                                render={<Link href={plan.href} />}
                                                nativeButton={false}
                                            >
                                                {plan.cta}
                                            </Button>
                                        ) : (
                                            <ContactDialog
                                                topic="sales"
                                                trigger={<Button className={ctaClassName(plan.popular)} variant="secondary" />}
                                            >
                                                {plan.cta}
                                            </ContactDialog>
                                        )}
                                    </div>


                                    {/* Features */}
                                    <div>
                                        <ul role="list" className="space-y-3 text-sm">
                                            {plan.includesPrevious && (
                                                <li className="flex items-center gap-3 font-medium">
                                                    {plan.includesPrevious}:
                                                </li>
                                            )}
                                            {plan.features.map((feature, featureIndex) => (
                                                <li key={featureIndex} className="flex items-center gap-3">
                                                    <Check className="text-muted-foreground size-4 flex-shrink-0" strokeWidth={2.5} />
                                                    <span>{feature}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </section>
    )
}
