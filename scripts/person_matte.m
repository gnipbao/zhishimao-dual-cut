// SPDX-License-Identifier: MIT
// Local BGRA -> 8-bit full-range foreground matte. One output frame per input.
#import <Foundation/Foundation.h>
#import <Vision/Vision.h>
#import <CoreVideo/CoreVideo.h>
#import <Accelerate/Accelerate.h>

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if (argc != 3) {fprintf(stderr, "usage: person_matte width height\n"); return 2;}
        int w=atoi(argv[1]), h=atoi(argv[2]);
        if(w<16 || h<16 || w>8192 || h>8192){ fprintf(stderr,"unsupported frame size\n");return 2;}
        size_t frameSize=(size_t)w*h;
        uint8_t *src=malloc(frameSize*4), *dst=malloc(frameSize);
        if(!src || !dst) return 3;
        VNSequenceRequestHandler *sequence=[VNSequenceRequestHandler new];
        VNGeneratePersonSegmentationRequest *matte=[VNGeneratePersonSegmentationRequest new];
        matte.qualityLevel=VNGeneratePersonSegmentationRequestQualityLevelAccurate;
        matte.outputPixelFormat=kCVPixelFormatType_OneComponent8;
        NSArray *reqs=@[matte];
        int n=0;
        for(;;){
            size_t got=fread(src,1,frameSize*4,stdin);
            if(got==0 && feof(stdin)) break;
            if(got!=frameSize*4){ fprintf(stderr,"incomplete source frame %d\n",n); return 4; }
            @autoreleasepool {
                CVPixelBufferRef in=NULL;
                CVReturn err=CVPixelBufferCreate(kCFAllocatorDefault,w,h,kCVPixelFormatType_32BGRA,
                   (__bridge CFDictionaryRef)@{(id)kCVPixelBufferIOSurfacePropertiesKey:@{}}, &in);
                if(err!=kCVReturnSuccess){fprintf(stderr,"CVPixelBufferCreate error %d\n",err);return 5;}
                CVPixelBufferLockBaseAddress(in,0);
                uint8_t *base=CVPixelBufferGetBaseAddress(in);
                size_t pitch=CVPixelBufferGetBytesPerRow(in);
                for(int y=0;y<h;++y) memcpy(base+y*pitch,src+y*w*4,w*4);
                CVPixelBufferUnlockBaseAddress(in,0);
                NSError *e=nil;
                BOOL ok=[sequence performRequests:reqs onCVPixelBuffer:in error:&e];
                CVPixelBufferRelease(in);
                if(!ok || !matte.results.count){fprintf(stderr,"Vision failed at %d: %s\n",n,e.description.UTF8String);return 6;}
                CVPixelBufferRef mask=matte.results.firstObject.pixelBuffer;
                CVPixelBufferLockBaseAddress(mask,kCVPixelBufferLock_ReadOnly);
                size_t mw=CVPixelBufferGetWidth(mask), mh=CVPixelBufferGetHeight(mask);
                size_t row=CVPixelBufferGetBytesPerRow(mask);
                uint8_t *p=CVPixelBufferGetBaseAddress(mask);
                if(!n)fprintf(stderr,"Vision %zux%zu -> %dx%d\n",mw,mh,w,h);
                if(mw==w && mh==h){for(int y=0;y<h;++y)memcpy(dst+y*w,p+y*row,w);}
                else{
                    vImage_Buffer a={p,mh,mw,row},b={dst,h,w,w};
                    if(vImageScale_Planar8(&a,&b,NULL,kvImageHighQualityResampling)!=kvImageNoError) return 7;
                }
                CVPixelBufferUnlockBaseAddress(mask,kCVPixelBufferLock_ReadOnly);
                if(fwrite(dst,1,frameSize,stdout)!=frameSize) return 8;
            }
            n++;
            if(n%100==0)fprintf(stderr,"%d frames\n",n);
        }
        free(src);free(dst);fprintf(stderr,"Done: %d frames\n",n);return n?0:9;
    }
}
