import { ChangeEvent, ReactNode, useRef } from 'react';
import { useCustomCover } from './CustomCoverStore';

interface CoverUploadProps {
  className?: string;
  children: ReactNode;
}

export const CoverUpload = ({ className, children }: CoverUploadProps) => {
  const input = useRef<HTMLInputElement>(null);
  const upload = useCustomCover(state => state.upload);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file?.type.startsWith('image/')) {
      upload(file);
    }
    // so that the same file can be chosen again
    event.target.value = '';
  };

  return (
    <>
      <input ref={input} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleChange} />
      <button type="button" className={className} onClick={() => input.current?.click()}>
        {children}
      </button>
    </>
  );
};
