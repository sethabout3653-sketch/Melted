import * as React from "react"
import { motion } from "motion/react"
import { cn } from "../../lib/utils"

interface ProgressProps {
  value?: number;
  className?: string;
  children?: React.ReactNode;
}

const Progress = React.forwardRef<HTMLDivElement, ProgressProps>(
  ({ className, value = 0, children, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        "relative h-2 w-full overflow-hidden rounded-full bg-secondary",
        className
      )}
      {...props}
    >
      <motion.div
        className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400"
        initial={{ width: 0 }}
        animate={{ width: `${value}%` }}
        transition={{
          type: "spring",
          stiffness: 300,
          damping: 35,
          restDelta: 0.01,
          restSpeed: 0.1
        }}
      />
      {children && (
        <div className="absolute inset-0 flex items-center justify-center text-xs text-white/70">
          {children}
        </div>
      )}
    </div>
  )
)
Progress.displayName = "Progress"

export { Progress }