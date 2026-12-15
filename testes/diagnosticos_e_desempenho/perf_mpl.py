import time, sys
sys.path.insert(0,__import__('os').path.join(__import__('os').path.dirname(__file__),'..','..','app'))
import tikz
for k,cod in enumerate(['import numpy as np\nx=np.linspace(0,6,200)\nplt.plot(x,np.sin(x+%d))\n'%0, 'import numpy as np\nx=np.linspace(0,6,200)\nplt.plot(x,np.sin(x+1))\n']):
    t=time.time(); r=tikz.roda_matplotlib(cod,'C:/wtex_t/d54'); print('matplotlib 2D #%d: %.1f s ok=%s'%(k,time.time()-t,r.get('ok')), (r.get('erro') or '')[:80])
cod3='import numpy as np\nfig=plt.figure()\nax=fig.add_subplot(111,projection="3d")\nX,Y=np.meshgrid(np.linspace(-2,2,40),np.linspace(-2,2,40))\nax.plot_surface(X,Y,np.sin(X*Y))\n'
t=time.time(); r=tikz.roda_matplotlib(cod3,'C:/wtex_t/d54'); print('matplotlib 3D superfície: %.1f s ok=%s'%(time.time()-t,r.get('ok')), (r.get('erro') or '')[:80])
