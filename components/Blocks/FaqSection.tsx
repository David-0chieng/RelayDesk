import { HeadsetIcon, LinkIcon, MessagesSquareIcon, MousePointerClickIcon, PlusIcon, SmartphoneIcon } from 'lucide-react'

import { ContactDialog } from '@/components/contact-dialog'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'

export function FaqSection() {
    const items = [
        {
            icon: MessagesSquareIcon,
            title: 'What is RelayDesk?',
            content:
                'A shared inbox for customer support. Messages from WhatsApp, Instagram, Facebook, email and your website chat arrive in one place, and your whole team works from the same list: assigning conversations, leaving internal notes and replying.'
        },
        {
            icon: LinkIcon,
            title: 'Which channels can I connect?',
            content:
                'WhatsApp Business, Instagram direct messages, Facebook Messenger, any email address you forward to RelayDesk, and a chat widget for your website. Replies go back out on whichever channel the customer used.'
        },
        {
            icon: SmartphoneIcon,
            title: 'Do my customers need to install anything?',
            content:
                'No. They keep messaging you on WhatsApp, Instagram, Facebook or email, the same as today. Only your team uses RelayDesk.'
        },
        {
            icon: MousePointerClickIcon,
            title: 'How do I get started?',
            content:
                'Sign up with your work email and you get a workspace with a website chat inbox already set up: paste one line on your site and messages start arriving. Connect WhatsApp, Instagram, Facebook or an email address from Settings → Inboxes whenever you are ready, then invite your team.'
        },
        {
            icon: LinkIcon,
            title: 'Can it talk to our other systems?',
            content:
                'Yes. Webhooks tell your systems when a conversation starts, a message arrives or a customer leaves a rating, and the API lets your shop or CRM add customers, post replies and close conversations.'
        },
        {
            icon: HeadsetIcon,
            title: 'How does pricing work?',
            content:
                'You pay per workspace, not per message. Free covers two teammates, Pro covers up to ten, and Business has no limit. You can move between plans whenever your team changes.'
        }
    ]
    return (
        <div id="faq" className='py-24 sm:py-32'>
            <div className="text-center mb-16">
                <h2 className="text-4xl md:text-5xl font-bold mb-4 text-neutral-800 dark:text-neutral-100">
                    Questions we get a lot
                </h2>
                <p className="text-lg md:text-xl text-neutral-600 dark:text-neutral-400 max-w-3xl mx-auto">
                    The short answers. If yours isn&apos;t here, ask us directly.
                </p>
            </div>
            <Accordion className='max-w-4xl mx-auto' defaultValue={['item-1']}>
                {items.map((item, index) => (
                    <AccordionItem key={index} value={`item-${index + 1}`}>
                        <AccordionTrigger className='py-4 **:data-[slot=accordion-trigger-icon]:hidden'>
                            <span className='flex items-center gap-4'>
                                <item.icon className='size-4 shrink-0' />
                                <span>{item.title}</span>
                            </span>
                            <PlusIcon className='text-muted-foreground pointer-events-none ml-auto size-4 shrink-0 transition-transform duration-200 group-aria-expanded/accordion-trigger:rotate-45' />
                        </AccordionTrigger>
                        <AccordionContent className='text-muted-foreground'>{item.content}</AccordionContent>
                    </AccordionItem>
                ))}
            </Accordion>
            <p className="mt-10 text-center text-muted-foreground">
                Still wondering about something?{' '}
                <ContactDialog
                    topic="question"
                    trigger={<button type="button" className="cursor-pointer font-medium text-foreground underline underline-offset-4 hover:decoration-2" />}
                >
                    Send us a message
                </ContactDialog>
            </p>
        </div>
    )
}
