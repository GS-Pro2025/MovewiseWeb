import React from 'react';
import { Image, StyleSheet, Text, View } from '@react-pdf/renderer';
import { companyLines, type ExportCompany } from './companyHeader';

const s = StyleSheet.create({
  wrap: { marginBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1.5, borderBottomColor: '#0B2863', paddingBottom: 8 },
  logo: { height: 48, maxWidth: 140, objectFit: 'contain', marginRight: 12 },
  name: { fontSize: 14, fontFamily: 'Helvetica-Bold', color: '#0B2863' },
  meta: { fontSize: 9, color: '#505050', marginTop: 2 },
  title: { fontSize: 13, fontFamily: 'Helvetica-Bold', color: '#0B2863', marginTop: 8 },
  subtitle: { fontSize: 9, color: '#505050', marginTop: 2 },
});

export const PdfCompanyHeader: React.FC<{
  company: ExportCompany | null | undefined;
  title: string;
  subtitle?: string;
  licenseLabel?: string;
}> = ({ company, title, subtitle, licenseLabel }) => {
  const info = companyLines(company, licenseLabel);
  return (
    <View style={s.wrap}>
      <View style={s.row}>
        {company?.logoDataUrl ? <Image src={company.logoDataUrl} style={s.logo} /> : null}
        <View>
          <Text style={s.name}>{info.name}</Text>
          {info.address ? <Text style={s.meta}>{info.address}</Text> : null}
          {info.license ? <Text style={s.meta}>{info.license}</Text> : null}
        </View>
      </View>
      <Text style={s.title}>{title}</Text>
      {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
    </View>
  );
};
