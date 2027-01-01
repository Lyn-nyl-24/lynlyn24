import {lessonSteps,styleTmf,pageSummary} from './lessons.js';

function references(item,root) {
    const add=(label,url)=>{
        const a=document.createElement('a');
        a.href=url;
        a.textContent=label;
        a.target='_blank';
        a.rel='noopener';
        root.append(a);
    };
    if(item.count) {
        add('Original history · s_2.save','s_2.txt');
        add('Isaksen, Stable stems · Table 8','https://arxiv.org/pdf/1407.8418#page=105');
        add('Lin–Wang–Xu · v126.3.cw49','https://doi.org/10.5281/zenodo.14875701');
        if(item.count>=10) {
            const note=document.createElement('p');
            note.textContent='The GUI test omits d₂(k) and d₂(m). These two inputs are added before the four multiplications. Table 8 uses motivic grading. Invert τ and read the classical classes in weight zero. The following links check both maps independently in the sphere archive.';
            root.append(note);
            for(const [name,n] of [['k',29],['m',35]])
                add('Check d₂('+name+') in the archive','../?stem='+n+'&s=7&page=2&view=cohomology&method=differential&step=quotient#atlas');
            const repo=item.source.split('web_ext/')[0];
            add('Source · Leibniz rule',repo+'ext/crates/sseq/src/sseq.rs#L400-L462');
            add('Source · reduction modulo boundaries',repo+'ext/crates/sseq/src/differential.rs#L84-L97');
        }
    }
    add('Chua · The Adams spectral sequence','https://arxiv.org/abs/2105.07628');
}

// The two existing panels share one Learn view. Keep the controller alive
// while the user is inspecting a product, differential, or history tab.
export function mountStudy(item,seq,restore) {
    const root=document.getElementById('ss-study');
    const el=id=>root.querySelector('#ss-'+id);
    const steps=lessonSteps(item,seq);
    const original=structuredClone(seq.history);
    const panel=window.display;
    const select=el('step');
    const prompt=el('prompt');
    let index=0;
    let pending=false;
    let focused=false;
    const requested=Number(new URL(location.href).searchParams.get('step'));
    root.hidden=false;
    root.querySelector('strong').textContent=item.title??item.module;
    prompt.textContent=(item.shift?'Subtract '+item.shift+' from the displayed stem. ':'')+item.prompt;
    el('source').href=item.source;
    el('source').textContent=item.title?'Original editor test':'Original module specification';
    el('method').textContent='Chart coordinates (n, s) mean stem n = t − s and filtration s. '+(item.title?
        'Each step runs its input history. Compute Eᵣ₊₁ = ker dᵣ / im dᵣ at each position, using incoming images and outgoing kernels. These pages depend on the inputs. They do not determine hidden extensions or the abutment.':
        'Resolve the specified module by minimal free modules. Applying graded Hom into the trivial module kills the minimal resolution differential. Count generators in (s, t) to obtain dim Ext. A product row gives the coordinates of the image in the indicated target basis. All results here concern E₂.');
    references(item,el('citations'));
    select.add(new Option('Overview','0'));
    steps.forEach((step,i)=>{
        const option=new Option('Step '+(i+1)+' / '+steps.length,String(i+1));
        option.title=step.title;
        select.add(option);
    });
    for(const tab of [panel.generalPanel,panel.classPanel]) {
        tab.addTab('Learn',function*(){yield root;});
    }
    const prefix=k=>original.slice(0,k);
    const matches=k=>JSON.stringify(seq.history)===JSON.stringify(prefix(k));
    function refresh() {
        const busy=window.commandCounter!==0||pending;
        const step=steps[index-1];
        const current=matches(step?.edits??original.length);
        el('back').disabled=busy||index===0;
        el('forward').disabled=busy||index===steps.length;
        el('forward').textContent=index?'›':'Start';
        el('forward').setAttribute('aria-label',index?'Next step':'Start calculation');
        el('return').disabled=el('edits').disabled=select.disabled=el('inspect').disabled=busy;
        el('edits').hidden=!seq.history.length;
        el('return').hidden=!item.focus;
        el('inspect').hidden=!index&&current;
        el('inspect').textContent=current?'Inspect step':'Restore step';
        el('value').textContent=busy?'Computing…':!current?
            'The history has changed. Restore this step to reproduce its result.':
            pageSummary(seq,step??item);
    }
    function locate(focus,page=2,tab=3) {
        panel.state=null;
        document.getElementById('ss-hint').textContent='';
        seq.chart.setPage(page-2);
        seq.select(focus&&seq.hasClasses(...focus,page)?focus:null);
        if(focus) seq.chart.goto(...focus);
        panel.currentPanel.gotoTab(tab);
        panel.currentPanel.inner.scrollTop=0;
    }
    function go(next,inspect=false) {
        if(pending||window.commandCounter||next<0||next>steps.length) return;
        const step=steps[next-1];
        const edits=step?.edits??original.length;
        if(!matches(edits)&&!matches(seq.history.length)&&
            !confirm('Restore the example? Save your edited history first if you want to keep it.')) {
            select.value=String(index);
            return;
        }
        index=next;
        select.value=String(index);
        function show() {
            pending=false;
            const url=new URL(location.href);
            if(index) url.searchParams.set('step',String(index));
            else url.searchParams.delete('step');
            if(url.href!==location.href) history.replaceState(history.state,'',url);
            if(item.id==='tmf-lines') styleTmf(seq,index||4);
            prompt.hidden=!!step;
            el('title').textContent=step?.title??'';
            el('body').textContent=step?.body??(steps.length?'':'The computed basis does not match this lesson. Inspect Main and Prod.');
            // Give the first guided step a readable scale on a phone. Keep
            // the user's zoom for subsequent steps and leave Fit available.
            if(index&&!focused&&seq.chart.width<600) {
                focused=true;
                const chart=seq.chart;
                chart.zoom.scaleTo(chart.select,Math.max(28,d3.zoomTransform(chart.svg).k));
            }
            locate(step?.focus??item.focus,step?.page,inspect?0:3);
            refresh();
        }
        if(matches(edits)) show();
        else {
            pending=true;
            refresh();
            restore(structuredClone(prefix(edits)),structuredClone(original.slice(edits).reverse()),show);
        }
    }
    select.onchange=()=>go(Number(select.value));
    el('back').onclick=()=>go(index-1);
    el('forward').onclick=()=>go(index+1);
    el('inspect').onclick=()=>go(index,matches(steps[index-1]?.edits??original.length));
    el('return').onclick=()=>locate(item.focus);
    el('edits').onclick=()=>locate(null,2,2);
    go(Number.isInteger(requested)&&requested>=1&&requested<=steps.length?requested:0);
    return {refresh,changed:()=>!matches(seq.history.length)};
}
