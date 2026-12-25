const { z } = require('zod');
const s = require('../../common/schemas');
const { istDate } = require('../../common/time');

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const emptyToNull = (schema) => z.preprocess((v) => (v === '' ? null : v), schema);
const textList = (name) => z.array(z.string().trim().min(1).max(100), { error: `${name} must be a list.` }).max(50).nullish();

const dateOfBirth = emptyToNull(
    s
        .date('Date of birth')
        .refine((v) => v < istDate() && v > '1900-01-01', 'Date of birth is invalid.')
        .nullish()
);

/** API field -> column. This is also the allow-list of what a profile can change. */
const PROFILE_COLUMNS = {
    firstName: 'first_name',
    lastName: 'last_name',
    dateOfBirth: 'date_of_birth',
    gender: 'gender',
    bloodGroup: 'blood_group',
    residentialAddress: 'residential_address',
    city: 'city',
    state: 'state',
    pincode: 'pincode',
    emergencyContactName: 'emergency_contact_name',
    emergencyContactRelation: 'emergency_contact_relation',
    emergencyContactNumber: 'emergency_contact_number',
    medicalConditions: 'medical_conditions',
    educationLevel: 'education_level',
    collegeName: 'college_name',
    profession: 'profession',
    skills: 'skills',
    languagesSpoken: 'languages_spoken',
    interestedActivities: 'interested_activities',
};

const profileFields = {
    firstName: s.requiredText('First name', 50).optional(),
    lastName: s.requiredText('Last name', 50).optional(),
    dateOfBirth,
    gender: s.clearableText('Gender', 20),
    bloodGroup: emptyToNull(z.enum(BLOOD_GROUPS, { error: 'Blood group is invalid.' }).nullish()),
    residentialAddress: s.clearableText('Address', 500),
    city: s.clearableText('City', 100),
    state: s.clearableText('State', 100),
    pincode: s.clearableText('Pincode', 10),
    emergencyContactName: s.clearableText('Emergency contact name', 100),
    emergencyContactRelation: s.clearableText('Emergency contact relation', 50),
    emergencyContactNumber: s.clearableText('Emergency contact number', 20),
    medicalConditions: s.clearableText('Medical conditions', 2000),
    educationLevel: s.clearableText('Education level', 100),
    collegeName: s.clearableText('College name', 150),
    profession: s.clearableText('Profession', 150),
    skills: textList('Skills'),
    languagesSpoken: textList('Languages'),
    interestedActivities: textList('Interests'),
};

const toColumns = (profile) =>
    Object.fromEntries(Object.entries(PROFILE_COLUMNS).map(([field, column]) => [column, profile[field]]).filter(([, v]) => v !== undefined));

const updateProfile = z.object(profileFields);

const adminUpdate = z
    .object({
        firstName: profileFields.firstName,
        lastName: profileFields.lastName,
        email: s.email.optional(),
        phoneNumber: emptyToNull(s.phone.nullish()),
    })
    .refine((v) => Object.values(v).some((x) => x !== undefined), 'No valid fields provided for update.');

const list = z.object({
    search: s.queryText,
    status: z.enum(['active', 'inactive']).optional().catch(undefined),
    sortBy: z.enum(['created', 'name', 'hours']).catch('created').default('created'),
    sortOrder: z.string().optional().transform((v) => (v?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC')),
    ...s.pageQuery(50, 1000),
});

module.exports = {
    profileFields, toColumns, updateProfile, adminUpdate, list,
    idParams: s.idParams('volunteer ID'),
};
