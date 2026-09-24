'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { Check } from 'lucide-react';

export interface StepItem {
  id: string | number;
  label: string;
  description?: string;
}

export interface StepperProps {
  steps: StepItem[];
  currentStep: number; // 0-indexed
  onStepClick?: (index: number) => void;
  className?: string;
}

export function Stepper({
  steps,
  currentStep,
  onStepClick,
  className,
}: StepperProps) {
  return (
    <div className={cn('w-full flex items-center justify-between', className)}>
      {steps.map((step, idx) => {
        const isCompleted = idx < currentStep;
        const isCurrent = idx === currentStep;

        return (
          <React.Fragment key={step.id}>
            <div
              className={cn(
                'flex items-center gap-3',
                onStepClick && isCompleted && 'cursor-pointer'
              )}
              onClick={() => isCompleted && onStepClick?.(idx)}
            >
              <div
                className={cn(
                  'w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-200 border-2 select-none shrink-0',
                  isCompleted
                    ? 'bg-primary border-primary text-white shadow-xs'
                    : isCurrent
                    ? 'border-primary bg-primary/10 text-primary ring-4 ring-primary/15'
                    : 'border-default bg-surface-subtle text-muted'
                )}
              >
                {isCompleted ? <Check className="w-4 h-4 stroke-[2.5]" /> : idx + 1}
              </div>

              <div className="hidden sm:flex flex-col text-left">
                <span
                  className={cn(
                    'text-xs font-semibold leading-tight',
                    isCurrent ? 'text-heading' : isCompleted ? 'text-heading' : 'text-muted'
                  )}
                >
                  {step.label}
                </span>
                {step.description && (
                  <span className="text-[11px] text-muted leading-tight mt-0.5">
                    {step.description}
                  </span>
                )}
              </div>
            </div>

            {idx < steps.length - 1 && (
              <div
                className={cn(
                  'flex-1 h-0.5 mx-3 sm:mx-4 transition-colors duration-200',
                  idx < currentStep ? 'bg-primary' : 'bg-default'
                )}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
