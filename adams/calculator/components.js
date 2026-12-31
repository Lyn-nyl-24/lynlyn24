/* Adapted from SpectralSequences/sseq at abac9192. See NOTICE.txt and ../upstream/LICENSE-MIT.txt. */
import {math as katex} from './math.js';
/**
 * A Web Component for an editable LaTeX field
 *
 * This renders and display `this.value` using KaTeX. When the element is
 * clicked, the display is replaced by an input box that allows the user to
 * edit the contents.
 *
 * If the content is modified, then a `change` event will be emitted (by the
 * embedded `<input>`, since `change` events bubble).
 *
 * This element contains exactly one `<input>` element (`this.input`)and
 * exactly one `<span>` element (`this.display`), of which exactly one will be
 * visible at any point in time. These components can be styled individually as
 * desired.
 *
 * @property {HTMLInputElement} input The underlying input element.
 * @property {HTMLSpanElement} display The underlying display element.
 * @property {string} value The value of the field as LaTeX code.
 */
class KaTeXInput extends HTMLElement {
    attributeChangedCallback(name, _oldValue, newValue) {
        if (name === 'width') {
            this.display.style.width = newValue;
            this.input.style.width = newValue;
            return;
        }
        if (name === 'input') {
            if (newValue !== null) {
                this.display.classList.add('input');
            }
        }
        this.input.setAttribute(name, newValue);
        if (name === 'value') {
            this.update();
        }
    }

    static get observedAttributes() {
        return [
            'value',
            'readonly',
            'required',
            'placeholder',
            'width',
            'input',
        ];
    }

    get value() {
        return this.input.value;
    }

    set value(value) {
        this.input.value = value;
    }

    update() {
        katex.render(this.value, this.display, {
            throwOnError: false,
        });
        if (this.value !== '') {
            this.display.style.removeProperty('display');
            this.input.style.display = 'none';
            this.setAttribute('tabindex', '0');
        }
    }

    constructor() {
        super();

        this.input = document.createElement('input');
        this.input.setAttribute('aria-label','TeX name');
        this.display = document.createElement('span');
        this.display.style.display = 'none';

        const showInput = () => {
            this.display.style.display = 'none';
            this.input.style.removeProperty('display');
            this.input.focus();
            this.input.select();
            this.removeAttribute('tabindex');
        };
        this.display.addEventListener('click', showInput);
        this.addEventListener('focusin', showInput);
        this.input.addEventListener('keyup', e => {
            if (e.key === 'Enter') {
                this.input.blur();
            }
        });
        this.input.addEventListener('focusout', () => {
            this.update();
        });
    }

    connectedCallback() {
        this.update();
        if (!this.input.isConnected) {
            this.appendChild(this.input);
            this.appendChild(this.display);
        }
    }
}
customElements.define('katex-input', KaTeXInput);

export let dialogOpen = 0;

// Use ordinary dialog and input elements. Browsers without customized built-in
// elements still get the same validation, Escape handling and focus behaviour.
export function prepareDialog(dialog) {
    const form=document.createElement('form');
    form.method='dialog';
    const title=document.createElement('h5');
    const refresh=()=>{
        title.textContent=dialog.getAttribute('header');
        dialog.setAttribute('aria-label',title.textContent);
    };
    refresh();
    new MutationObserver(refresh).observe(dialog,{attributes:true,attributeFilter:['header']});
    form.append(title,...dialog.childNodes);
    dialog.append(form);
    for(const input of dialog.querySelectorAll('input[is="class-input"]')) {
        const length=Number(input.getAttribute('length'));
        input.required=true;
        input.setAttribute('aria-label',input.name||'Class coefficients');
        input.placeholder='['+Array.from({length},(_,i)=>i===0?1:0).join(', ')+']';
        if(length===1&&!input.value) input.value='[1]';
        input.style.width=(1.5+1.2*length)+'rem';
    }
    const open=dialog.showModal.bind(dialog);
    dialog.showModal=()=>{
        open();
        dialogOpen++;
        document.activeElement?.select?.();
    };
    dialog.addEventListener('close',()=>dialogOpen--);
    return dialog;
}

/**
 * A slider checkbox
 */
class CheckboxSwitch extends HTMLElement {
    static get observedAttributes() {
        return ['checked'];
    }

    attributeChangedCallback(name, _oldValue, newValue) {
        this.checkbox.setAttribute(name, newValue);
    }

    static STYLE = `
/**
 * Adapted from https://www.w3schools.com/howto/howto_css_switch.asp
 * There are three parameters one can control - the width (w), the height (h)
 * and the margin (m).
 * */
label {
    position: relative;
    display: inline-block;
    width: 32px; /* w */
    height: 20px; /* h */
}

input {
    opacity: 0;
    width: 0;
    height: 0;
}

span {
    position: absolute;
    cursor: pointer;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    border-radius: 20px; /* h */
    background-color: #ccc;
    transition: 0.4s;
}

span:before {
    position: absolute;
    content: '';
    height: 14px; /* h - 2m */
    width: 14px; /* h - 2m */
    left: 3px; /* m */
    bottom: 3px; /* m */
    background-color: white;
    border-radius: 50%;
    transition: 0.4s;
}

input:checked + span {
    background-color: #67a1f8;
}

input:focus + span {
    box-shadow: 0 0 3px #67a1f8;
}

input:checked + span:before {
    transform: translateX(12px); /* w - h */
}
`;

    constructor() {
        super();

        const shadow = this.attachShadow({ mode: 'open' });

        const style = new CSSStyleSheet();
        style.replaceSync(CheckboxSwitch.STYLE);

        const label = document.createElement('label');

        this.checkbox = document.createElement('input');
        this.checkbox.setAttribute('type', 'checkbox');
        this.checkbox.setAttribute('aria-label','Permanent product');

        const slider = document.createElement('span');

        shadow.adoptedStyleSheets.push(style);

        label.appendChild(this.checkbox);
        label.appendChild(slider);
        shadow.appendChild(label);
    }

    get checked() {
        return this.checkbox.checked;
    }

    set checked(checked) {
        this.checkbox.checked = checked;
    }
}
customElements.define('checkbox-switch', CheckboxSwitch);

prepareDialog(document.getElementById('unitsseq-dialog'));
