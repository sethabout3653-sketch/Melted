import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Upload } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface FileUploadProps {
  onFilesSelected: (files: FileList | File[]) => void;
  title?: string;
  subtitle?: string;
  multiple?: boolean;
  accept?: string;
  className?: string;
}

/**
 * Aceternity File Upload dropzone: crisp layered tile animation with drag-over detection.
 */
export const FileUpload: React.FC<FileUploadProps> = ({
  onFilesSelected,
  title = 'Upload files',
  subtitle = 'Drag and drop files here, or click to browse from your computer',
  multiple = true,
  accept,
  className,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => inputRef.current?.click()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          e.stopPropagation();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        e.stopPropagation();
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setDragging(false);
        if (e.dataTransfer?.files?.length) {
          onFilesSelected(e.dataTransfer.files);
        }
      }}
      className={cn(
        'group/upload relative w-full rounded-2xl border border-dashed p-7 text-center transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]',
        dragging
          ? 'border-[var(--brand-blue)] bg-[var(--brand-blue)]/8'
          : 'border-black/[0.14] dark:border-white/[0.14] bg-black/[0.015] dark:bg-white/[0.02] hover:border-[var(--brand-blue)]/55 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]',
        className
      )}
    >
      <input
        ref={inputRef}
        type="file"
        multiple={multiple}
        accept={accept}
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            onFilesSelected(e.target.files);
          }
          e.target.value = '';
        }}
      />

      <div className="relative mx-auto w-24 h-24 flex items-center justify-center mb-3">
        <div className="absolute inset-1 rounded-xl border border-dashed border-[var(--brand-blue)]/45 opacity-0 group-hover/upload:opacity-100 transition-opacity" />
        <motion.div
          animate={dragging ? { x: 10, y: -10, scale: 1.04 } : undefined}
          whileHover={{ x: 10, y: -10 }}
          transition={{ type: 'spring', stiffness: 320, damping: 24 }}
          className="relative z-10 w-16 h-16 rounded-xl bg-white dark:bg-zinc-900 border border-black/[0.08] dark:border-white/[0.12] shadow-[0_12px_30px_-8px_rgba(0,0,0,0.2)] flex items-center justify-center text-zinc-700 dark:text-zinc-200 group-hover/upload:text-[var(--brand-blue)]"
        >
          <Upload className="w-5 h-5" />
        </motion.div>
      </div>

      <p className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100">
        {dragging ? 'Drop to add files' : title}
      </p>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mx-auto leading-relaxed">
        {subtitle}
      </p>
    </div>
  );
};
