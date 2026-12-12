"""Generate the durable quote annex from the published legal text.
Change VERSION when publishing changed terms. Requires lxml and reportlab.
"""
from pathlib import Path
from base64 import b64encode
from hashlib import sha256
from html import escape
from lxml import html
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.pagesizes import A4
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
VERSION='2026-12-12-v2'
root=Path(__file__).resolve().parents[1]
src=html.fromstring((root/'legal.html').read_text())
dest=root/'documents'/f'CGV-Mecascope-{VERSION}.pdf'
styles=getSampleStyleSheet()
styles.add(ParagraphStyle(name='AnnexBody',fontName='Helvetica',fontSize=9.6,leading=12.7,spaceAfter=6,textColor=colors.HexColor('#24303d')))
styles.add(ParagraphStyle(name='AnnexSmall',parent=styles['AnnexBody'],fontSize=8.8,leading=12))
styles.add(ParagraphStyle(name='AnnexHead',fontName='Helvetica-Bold',fontSize=13.2,leading=16,spaceAfter=8,spaceBefore=10,keepWithNext=True,textColor=colors.HexColor('#213449')))
styles.add(ParagraphStyle(name='AnnexSub',parent=styles['AnnexHead'],fontSize=10.4,leading=13,spaceBefore=8,spaceAfter=4))
def runs(el):
    out=escape(el.text or '')
    for child in el:
        if child.tag=='br':
            x='<br/>'
        elif child.tag in ('strong','b'):
            x='<b>'+runs(child)+'</b>'
        elif child.tag=='a':
            href=child.get('href','')
            if href.startswith('#'): href='https://xn--mcascope-b1a.fr/legal.html'+href
            x='<link href="'+escape(href,quote=True)+'" color="#25466e">'+runs(child)+'</link>' if href.startswith(('https://','mailto:','tel:')) else runs(child)
        else:
            x=runs(child)
        out+=x+escape(child.tail or '')
    return out
story=[Paragraph('Mécascope',styles['AnnexHead']),Paragraph('Conditions générales de vente',styles['Title']),
       Paragraph('Copie au 12 décembre 2026 (révision 2) à conserver avec votre devis.',styles['AnnexBody']),Spacer(1,7)]
for section_id in ('mentions','cgv','retractation','mediation'):
    section=src.get_element_by_id(section_id)
    for el in section:
        if el.tag=='table':
            rows=[[Paragraph(runs(cell),styles['AnnexSmall']) for cell in row] for row in el.xpath('.//tr')]
            table=Table(rows,colWidths=[155,58,284],repeatRows=1,hAlign='LEFT')
            table.setStyle(TableStyle([('VALIGN',(0,0),(-1,-1),'TOP'),('BACKGROUND',(0,0),(-1,0),colors.HexColor('#e8eff7')),
                                       ('GRID',(0,0),(-1,-1),0.35,colors.HexColor('#899aab')),('TOPPADDING',(0,0),(-1,-1),5)]))
            story.extend([table,Spacer(1,6)])
        elif el.tag in ('h2','h3','p','blockquote') and not (section_id=='cgv' and el.tag=='h2'):
            story.append(Paragraph(runs(el),styles[('AnnexHead' if el.tag=='h2' else 'AnnexSub' if el.tag=='h3' else 'AnnexBody')]))
def footer(canvas,doc):
    canvas.setStrokeColor(colors.HexColor('#e0b988'))
    canvas.line(48,44,A4[0]-48,44)
    canvas.setFillColor(colors.HexColor('#4a5664'))
    canvas.setFont('Helvetica',8)
    canvas.drawString(48,31,'Mécascope · Conditions générales de vente · À conserver avec le devis')
    canvas.drawRightString(A4[0]-48,31,str(doc.page))
SimpleDocTemplate(str(dest),pagesize=A4,leftMargin=48,rightMargin=48,topMargin=43,bottomMargin=58,
 title='Mécascope – Conditions générales de vente',author='Mécascope',invariant=True).build(story,onFirstPage=footer,onLaterPages=footer)
b=dest.read_bytes()
(root/'lib'/'annexe-cgv-vehicule.mjs').write_text(
    '// Généré depuis legal.html par scripts/build-cgv-vehicle-annex.py ; version figée.\n'
    f"export const vehicleCgvVersion='{VERSION}';\n"
    f"export const vehicleCgvHash='{sha256(b).hexdigest()}';\n"
    f"export const vehicleCgvFile='{dest.name}';\n"
    "export const vehicleCgvUrl='/documents/'+vehicleCgvFile;\n"
    f"export const vehicleCgvAttachment=Object.freeze({{filename:vehicleCgvFile,content_type:'application/pdf',content:'{b64encode(b).decode()}'}});\n"
)
